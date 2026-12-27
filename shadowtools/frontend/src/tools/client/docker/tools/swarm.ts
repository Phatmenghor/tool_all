/* Docker Tools: Swarm cluster, node, service and stack generators. Output only: nothing is run by this page. */
import { num, obj, parseInspect, str } from "../core/c-diag";
import { bo, ident, inputD, invalid, items, lim, nu, oneLine, pick, se, shellOpt, ta, tool, tx, type DockerTool } from "../core/c-kit";
import { Script, psq, shq, type Flavor } from "../core/c-script";
import { lintCompose, parseCompose, servicesOf, stringifyCompose, type Json } from "../core/compose";
import { readService, serviceCommand, serviceCompose, serviceOptions } from "../core/c-swarm";
import { out } from "../core/spec";
import { swarmMore } from "./swarm-more";

const T = "text/plain";
const PORTS_NOTE: [string, string] = [
  "Open between all nodes: 2377/tcp (managers only), 7946/tcp and udp, 4789/udp (overlay data). If the overlay is encrypted also allow ESP (IP protocol 50).",
  "បើករវាង node ទាំងអស់៖ 2377/tcp (manager តែប៉ុណ្ណោះ) 7946/tcp និង udp 4789/udp (ទិន្នន័យ overlay)។ បើ overlay អ៊ីនគ្រីប ត្រូវអនុញ្ញាត ESP (IP protocol 50) ផង។",
];
const q = (f: Flavor) => (f === "bash" ? shq : psq);
const SWARM_REFS = ["swarm", "swarm-secrets", "cli-reference"];
const ip = (v: string, what: string) => {
  const s = v.trim();
  if (!/^[0-9a-fA-F:.]+(:\d{1,5})?$/.test(s) && !/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(s)) invalid(`${what}: ${s.slice(0, 40)}`);
  return s;
};

const init = tool({
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Docker Swarm Init",
  ov: [
    "Generates docker swarm init with the advertise and listen addresses, optional autolock, certificate expiry and default address pool, and lists the ports to open and what to save afterwards.",
    "បង្កើត docker swarm init ជាមួយអាសយដ្ឋាន advertise និង listen autolock ស្រេចចិត្ត ការផុតកំណត់វិញ្ញាបនបត្រ និង address pool លំនាំដើម ហើយរាយច្រកដែលត្រូវបើក និងអ្វីដែលត្រូវរក្សាទុកក្រោយ។",
  ],
  use: ["Use it when you create the first manager of a new swarm.", "ប្រើវាពេលអ្នកបង្កើត manager ដំបូងនៃ swarm ថ្មី។"],
  limit: lim(
    "Run it once, on the first manager only. With autolock the unlock key is printed once: store it outside the swarm, losing it can make the swarm unrecoverable after a restart.",
    "ដំណើរការវាតែម្តង លើ manager ដំបូងតែប៉ុណ្ណោះ។ ជាមួយ autolock សោដោះសោត្រូវបានបោះពុម្ពម្តង៖ រក្សាទុកនៅក្រៅ swarm ការបាត់បង់វាអាចធ្វើឱ្យ swarm មិនអាចស្តារបានបន្ទាប់ពី restart។",
    "generated",
  ),
  options: [
    tx(
      "advertiseAddr",
      "192.168.1.10",
      "Address other nodes use to reach this manager (IP or interface, optional :port).",
      "អាសយដ្ឋានដែល node ផ្សេងប្រើដើម្បីទៅដល់ manager នេះ (IP ឬ interface :port ស្រេចចិត្ត)។",
    ),
    tx(
      "listenAddr",
      "",
      "Address to listen on for cluster traffic (default 0.0.0.0:2377).",
      "អាសយដ្ឋានដែលស្តាប់សម្រាប់ចរាចរណ៍ cluster (លំនាំដើម 0.0.0.0:2377)។",
    ),
    bo("autolock", false, "Encrypt Raft logs at rest with an unlock key (--autolock).", "អ៊ីនគ្រីប Raft log ពេលសម្រាក់ជាមួយសោដោះសោ (--autolock)។"),
    tx("certExpiry", "2160h", "Node certificate validity (default 2160h = 90 days).", "សុពលភាពវិញ្ញាបនបត្រ node (លំនាំដើម 2160h = 90 ថ្ងៃ)។"),
    tx(
      "addrPool",
      "",
      "Default overlay address pool CIDR, for example 10.20.0.0/16 (optional).",
      "address pool overlay លំនាំដើម CIDR ឧទាហរណ៍ 10.20.0.0/16 (ស្រេចចិត្ត)។",
    ),
  ],
  samples: [{}, { advertiseAddr: "eth0", autolock: true, addrPool: "10.20.0.0/16", listenAddr: "0.0.0.0:2377" }],
  related: ["docker-swarm-join-command-generator", "docker-swarm-high-availability-configuration-generator", "docker-swarm-reference"],
  refs: SWARM_REFS,
  run: (o) => {
    const adv = ip(o.str("advertiseAddr", "192.168.1.10")!, "advertiseAddr");
    const listen = o.str("listenAddr", "")!;
    const pool = o.str("addrPool", "")!;
    const exp = o.str("certExpiry", "2160h")!;
    if (!/^\d{1,5}h$/.test(exp)) invalid("certExpiry");
    if (pool && !/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/.test(pool)) invalid("addrPool");
    const parts = [
      "docker swarm init",
      `--advertise-addr ${shq(adv)}`,
      ...(listen ? [`--listen-addr ${shq(ip(listen, "listenAddr"))}`] : []),
      `--cert-expiry ${exp}`,
      ...(o.bool("autolock", false) ? ["--autolock"] : []),
      ...(pool ? [`--default-addr-pool ${pool}`] : []),
    ];
    const L = [
      parts.join(" \\\n  "),
      "",
      `# ${pick(PORTS_NOTE)}`,
      "# After init, on this manager:",
      "#   docker swarm join-token worker    (print the worker join command)",
      "#   docker node ls",
      ...(o.bool("autolock", false)
        ? ["# Autolock: save the unlock key printed above in a password manager. After a manager restart: docker swarm unlock"]
        : []),
      "# Back up /var/lib/docker/swarm after the cluster is configured (stop Docker on that manager first).",
    ];
    return out(L.join("\n"), "swarm-init.sh", {}, T);
  },
});

const join = tool({
  kh: "ឧបករណ៍បង្កើតពាក្យបញ្ជា Docker Swarm Join",
  ov: [
    "Generates docker swarm join for a worker or manager. The join token is read from an environment variable and never written into the output, with the commands to get the token on a manager.",
    "បង្កើត docker swarm join សម្រាប់ worker ឬ manager។ token ចូលរួមត្រូវបានអានពីអថេរបរិស្ថាន ហើយមិនត្រូវបានសរសេរចូលលទ្ធផលទេ ជាមួយពាក្យបញ្ជាដើម្បីយក token លើ manager។",
  ],
  use: ["Use it on each new node that should join an existing swarm.", "ប្រើវាលើ node ថ្មីនីមួយៗដែលគួរចូលរួម swarm ដែលមានស្រាប់។"],
  limit: lim(
    "The token grants membership: treat it as a secret, do not paste it into chat or tickets, and rotate it after use with docker swarm join-token --rotate.",
    "token ផ្តល់សមាជិកភាព៖ ចាត់ទុកវាជាសម្ងាត់ កុំបិទភ្ជាប់ក្នុងការជជែក ឬសំបុត្រ ហើយបង្វិលវាបន្ទាប់ពីប្រើជាមួយ docker swarm join-token --rotate។",
    "generated",
    "secrets",
  ),
  sensitive: true,
  options: [
    se("role", ["worker", "manager"], "worker", "Role of the joining node.", "តួនាទីរបស់ node ដែលចូលរួម។"),
    tx("managerAddr", "192.168.1.10:2377", "Address of a manager (host:2377).", "អាសយដ្ឋានរបស់ manager (host:2377)។"),
    tx("tokenVar", "SWARM_JOIN_TOKEN", "Environment variable that holds the token.", "អថេរបរិស្ថានដែលផ្ទុក token។"),
    tx("advertiseAddr", "", "Address this node advertises (optional).", "អាសយដ្ឋានដែល node នេះប្រកាស (ស្រេចចិត្ត)។"),
    shellOpt,
  ],
  samples: [{}, { role: "manager", managerAddr: "10.0.0.5:2377", advertiseAddr: "10.0.0.7", shell: "powershell" }],
  related: [
    "docker-swarm-initialization-command-generator",
    "docker-swarm-node-configuration-generator",
    "docker-swarm-troubleshooting-tool",
  ],
  refs: SWARM_REFS,
  run: (o) => {
    const f = o.str("shell", "bash") as Flavor;
    const role = o.str("role", "worker", false, ["worker", "manager"])!;
    const mgr = ip(o.str("managerAddr", "192.168.1.10:2377")!, "managerAddr");
    const tv = ident(o.str("tokenVar", "SWARM_JOIN_TOKEN")!, "tokenVar");
    const adv = o.str("advertiseAddr", "")!;
    const sc = new Script(f, `Join the swarm as a ${role}`, false);
    sc.comment(`On a manager, get the token: docker swarm join-token ${role} -q   (copy it into ${tv}, do not paste it anywhere else)`);
    const tok = f === "bash" ? `"$${tv}"` : `$env:${tv}`;
    sc.raw(`docker swarm join --token ${tok}${adv ? ` --advertise-addr ${q(f)(ip(adv, "advertiseAddr"))}` : ""} ${q(f)(mgr)}`);
    sc.comment(pick(PORTS_NOTE)).comment("Verify on a manager: docker node ls");
    return out(sc.toString(), `swarm-join.${f === "bash" ? "sh" : "ps1"}`, {}, T);
  },
});

const nodeCfg = tool({
  kh: "ឧបករណ៍បង្កើតការកំណត់ Node របស់ Docker Swarm",
  ov: [
    "Generates docker node update commands for labels, availability (active, pause, drain) and promote or demote, with the effect of each change on running tasks.",
    "បង្កើតពាក្យបញ្ជា docker node update សម្រាប់ label ភាពអាចរកបាន (active, pause, drain) និង promote ឬ demote ជាមួយផលប៉ះពាល់នៃការផ្លាស់ប្តូរនីមួយៗលើ task ដែលកំពុងដំណើរការ។",
  ],
  use: [
    "Use it to prepare a node for maintenance or to label nodes for placement.",
    "ប្រើវាដើម្បីរៀបចំ node សម្រាប់ការថែទាំ ឬដាក់ label node សម្រាប់ការកំណត់ទីតាំង។",
  ],
  limit: lim(
    "Drain moves the tasks of that node to other nodes: check that they have capacity. Demoting a manager can break quorum: count the remaining managers first. Run on a manager.",
    "Drain ផ្លាស់ទី task របស់ node នោះទៅ node ផ្សេង៖ ពិនិត្យថាពួកវាមានសមត្ថភាព។ ការ demote manager អាចបំបែក quorum៖ រាប់ manager ដែលនៅសល់ជាមុន។ ដំណើរការលើ manager។",
    "generated",
  ),
  options: [
    tx("node", "worker-1", "Node hostname or ID.", "hostname ឬ ID របស់ node។"),
    se("availability", ["keep", "active", "pause", "drain"], "keep", "Availability to set.", "ភាពអាចរកបានដែលត្រូវកំណត់។"),
    se("role", ["keep", "promote", "demote"], "keep", "Change the role.", "ប្តូរតួនាទី។"),
    ta("labels", "Labels to add, key=value per line (for example zone=a).", "label ដែលត្រូវបន្ថែម key=value មួយក្នុងមួយបន្ទាត់ (ឧទាហរណ៍ zone=a)។"),
    ta("removeLabels", "Label keys to remove, one per line.", "key label ដែលត្រូវលុប មួយក្នុងមួយបន្ទាត់។"),
  ],
  samples: [{ labels: "zone=a\ndisk=ssd" }, { node: "mgr-3", availability: "drain", role: "demote", removeLabels: "zone" }],
  related: [
    "docker-swarm-placement-constraint-generator",
    "docker-swarm-node-inspect-analyzer",
    "docker-swarm-high-availability-configuration-generator",
  ],
  refs: SWARM_REFS,
  run: (o) => {
    const node = ident(o.str("node", "worker-1")!, "node");
    const L: string[] = [];
    const av = o.str("availability", "keep", false, ["keep", "active", "pause", "drain"])!;
    const role = o.str("role", "keep", false, ["keep", "promote", "demote"])!;
    const labels = items(o.str("labels", "")!, 30).map((l) => {
      if (!/^[A-Za-z0-9_.-]+=[A-Za-z0-9_.:/-]*$/.test(l)) invalid(`label: ${l.slice(0, 40)}`);
      return l;
    });
    const rm = items(o.str("removeLabels", "")!, 30).map((l) =>
      /^[A-Za-z0-9_.-]+$/.test(l) ? l : invalid(`label key: ${l.slice(0, 40)}`),
    );
    if (av !== "keep") L.push(`docker node update --availability ${av} ${node}`);
    for (const l of labels) L.push(`docker node update --label-add ${shq(l)} ${node}`);
    for (const l of rm) L.push(`docker node update --label-rm ${shq(l)} ${node}`);
    if (role === "promote") L.push(`docker node promote ${node}`);
    if (role === "demote")
      L.push(`# Check quorum first: docker node ls (managers must stay an odd number, a majority reachable)`, `docker node demote ${node}`);
    if (!L.length) L.push(`docker node inspect --pretty ${node}`);
    if (av === "drain") L.unshift("# Drain: running tasks move to other nodes. Check capacity: docker node ls; docker service ls", "");
    L.push("", `docker node inspect --pretty ${node}`);
    return out(L.join("\n"), "node-config.sh", {}, T);
  },
});

const nodeInspect = tool({
  kh: "ឧបករណ៍វិភាគ Docker Swarm Node Inspect",
  ov: [
    "Reads docker node inspect JSON (one or many nodes) or docker node ls text and reports role, availability, status, manager reachability and leader, labels, resources and engine version, then flags quorum risks.",
    "អាន JSON របស់ docker node inspect (មួយ ឬច្រើន node) ឬអត្ថបទ docker node ls ហើយរាយការណ៍តួនាទី ភាពអាចរកបាន ស្ថានភាព ភាពចូលដល់បាន និង leader របស់ manager label ធនធាន និងកំណែ engine ហើយសម្គាល់ហានិភ័យ quorum។",
  ],
  use: ["Use it to read cluster health from a paste.", "ប្រើវាដើម្បីអានសុខភាព cluster ពីអ្វីដែលបានបិទភ្ជាប់។"],
  limit: lim(
    "Only the pasted fields are read: it does not talk to the cluster. A single snapshot cannot show flapping nodes.",
    "មានតែវាលដែលបានបិទភ្ជាប់ត្រូវបានអាន៖ វាមិននិយាយជាមួយ cluster ទេ។ រូបថតតែមួយមិនអាចបង្ហាញ node ដែលផ្លាស់ប្តូរញឹកញាប់។",
    "pasted",
  ),
  input: true,
  options: [
    inputD("Paste docker node inspect (JSON) or docker node ls output.", "បិទភ្ជាប់ docker node inspect (JSON) ឬលទ្ធផល docker node ls។"),
  ],
  samples: [
    {
      input: JSON.stringify([
        {
          ID: "abc123",
          Spec: { Role: "manager", Availability: "active", Labels: { zone: "a" } },
          Description: { Hostname: "mgr-1", Resources: { NanoCPUs: 4e9, MemoryBytes: 8589934592 }, Engine: { EngineVersion: "28.0.4" } },
          Status: { State: "ready", Addr: "10.0.0.5" },
          ManagerStatus: { Leader: true, Reachability: "reachable", Addr: "10.0.0.5:2377" },
        },
        {
          ID: "def456",
          Spec: { Role: "manager", Availability: "active" },
          Description: { Hostname: "mgr-2", Engine: { EngineVersion: "28.0.4" } },
          Status: { State: "down" },
          ManagerStatus: { Reachability: "unreachable" },
        },
      ]),
    },
    {
      input:
        "ID                            HOSTNAME   STATUS    AVAILABILITY   MANAGER STATUS   ENGINE VERSION\nabc123 *                      mgr-1      Ready     Active         Leader           28.0.4\ndef456                        wkr-1      Ready     Drain                           28.0.4\n",
    },
  ],
  related: ["docker-swarm-topology-visualizer", "docker-swarm-node-configuration-generator", "docker-swarm-troubleshooting-tool"],
  refs: SWARM_REFS,
  run: (_o, text) => {
    const objs = parseInspect(text);
    const L = [`# ${pick(["Swarm node analysis", "ការវិភាគ node Swarm"])}`, ""];
    let managers = 0;
    let reachable = 0;
    const warn: string[] = [];
    if (objs?.length) {
      L.push(
        "| node | role | availability | status | manager | leader | CPUs | memory | engine |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
      );
      for (const n of objs) {
        const sp = obj(n.Spec);
        const d = obj(n.Description);
        const ms = obj(n.ManagerStatus);
        const res = obj(d.Resources);
        const cpu = num(res.NanoCPUs);
        const mem = num(res.MemoryBytes);
        const role = str(sp.Role);
        if (role === "manager") {
          managers += 1;
          if (str(ms.Reachability) === "reachable") reachable += 1;
        }
        const state = str(obj(n.Status).State);
        if (state && state !== "ready") warn.push(`${str(d.Hostname) || str(n.ID)}: status ${state}`);
        if (role === "manager" && str(ms.Reachability) && str(ms.Reachability) !== "reachable")
          warn.push(`${str(d.Hostname)}: manager ${str(ms.Reachability)}`);
        L.push(
          `| ${str(d.Hostname) || str(n.ID).slice(0, 8)} | ${role || "?"} | ${str(sp.Availability) || "?"} | ${state || "?"} | ${str(ms.Reachability) || "-"} | ${ms.Leader === true ? "yes" : "-"} | ${cpu ? cpu / 1e9 : "?"} | ${mem ? `${Math.round(mem / 1048576)} MiB` : "?"} | ${str(obj(d.Engine).EngineVersion) || "?"} |`,
        );
      }
    } else {
      const rows = text.split(/\r?\n/).filter((l) => l.trim());
      for (const r of rows.slice(0, 200))
        if (/\b(Leader|Reachable|Unreachable)\b/.test(r) || /Ready|Down/.test(r))
          L.push(
            `    ${r
              .replace(/\s{2,}/g, "  ")
              .trim()
              .slice(0, 200)}`,
          );
      managers = rows.filter((r) => /\b(Leader|Reachable|Unreachable)\b/.test(r)).length;
      reachable = rows.filter((r) => /\b(Leader|Reachable)\b/.test(r)).length;
      for (const r of rows) if (/\bDown\b|Unreachable/.test(r)) warn.push(r.replace(/\s+/g, " ").slice(0, 120));
    }
    if (managers) {
      const need = Math.floor(managers / 2) + 1;
      L.push("", `${pick(["Managers", "manager"])}: ${managers}; ${pick(["reachable", "ចូលដល់បាន"])}: ${reachable}; quorum ${need}.`);
      if (reachable < need)
        warn.push(
          pick([
            "Quorum is lost: the swarm cannot change state until managers return.",
            "quorum បាត់៖ swarm មិនអាចផ្លាស់ប្តូរស្ថានភាពរហូតទាល់តែ manager ត្រឡប់មកវិញ។",
          ]),
        );
      if (managers % 2 === 0)
        warn.push(
          pick([
            "An even number of managers adds risk without adding fault tolerance: use 3, 5 or 7.",
            "ចំនួន manager គូបន្ថែមហានិភ័យដោយមិនបន្ថែមការអត់ឱនកំហុស៖ ប្រើ 3, 5 ឬ 7។",
          ]),
        );
      if (managers === 1) warn.push(pick(["A single manager is a single point of failure.", "manager តែមួយគឺជាចំណុចបរាជ័យតែមួយ។"]));
    }
    if (warn.length) L.push("", `## ${pick(["Warnings", "ការព្រមាន"])}`, "", ...warn.map((w) => `- ${w}`));
    return out(L.join("\n"), "node-analysis.md", { warnings: warn.length }, "text/markdown");
  },
});

const svcCreate = tool({
  kh: "ឧបករណ៍បង្កើត Docker Swarm Service",
  ov: [
    "Generates docker service create with replicas or global mode, published ports, networks, placement, resource limits, a health check, update and rollback policy, secrets, configs and mounts.",
    "បង្កើត docker service create ជាមួយ replica ឬរបៀប global ច្រកដែលបោះពុម្ព បណ្តាញ ការកំណត់ទីតាំង ដែនកំណត់ធនធាន health check គោលនយោបាយ update និង rollback secrets configs និង mounts។",
  ],
  use: ["Use it for a one-off service without a stack file.", "ប្រើវាសម្រាប់ service ម្តងដោយគ្មានឯកសារ stack។"],
  limit: lim(
    "Environment variables whose names look like secrets are refused: create swarm secrets instead. Resource numbers are your choice, not measured. Run on a manager.",
    "អថេរបរិស្ថានដែលឈ្មោះមើលទៅដូច secret ត្រូវបានបដិសេធ៖ បង្កើត swarm secrets ជំនួស។ លេខធនធានគឺជាជម្រើសរបស់អ្នក មិនបានវាស់ទេ។ ដំណើរការលើ manager។",
    "generated",
  ),
  options: [
    ...serviceOptions,
    bo(
      "registryAuth",
      false,
      "Send registry credentials to the nodes (--with-registry-auth) for a private registry.",
      "ផ្ញើព័ត៌មានសម្ងាត់ registry ទៅ node (--with-registry-auth) សម្រាប់ registry ឯកជន។",
    ),
    shellOpt,
  ],
  samples: [
    {},
    {
      name: "api",
      image: "ghcr.io/acme/api:1.2.0",
      replicas: 4,
      ports: "443:8443",
      network: "appnet",
      constraints: "node.role==worker",
      limitCpu: "0.5",
      limitMemory: "256M",
      secrets: "db_password",
      registryAuth: true,
      shell: "powershell",
    },
  ],
  related: ["docker-swarm-stack-generator", "docker-swarm-service-update-generator", "docker-swarm-service-scale-generator"],
  refs: SWARM_REFS,
  run: (o) => {
    const s = readService(o);
    const f = o.str("shell", "bash") as Flavor;
    const cmd = serviceCommand(
      s,
      f,
      "create",
      ["docker service create"],
      [...(o.bool("registryAuth", false) ? ["--with-registry-auth"] : []), "--detach=false", q(f)(s.image)],
    );
    return out(
      `${cmd}\n\n# Check: docker service ps ${s.name}; docker service logs ${s.name}\n`,
      `service-${s.name}.${f === "bash" ? "sh" : "ps1"}`,
      {},
      T,
    );
  },
});

const svcUpdate = tool({
  kh: "ឧបករណ៍បង្កើតការធ្វើបច្ចុប្បន្នភាព Docker Swarm Service",
  ov: [
    "Generates docker service update to change the image, ports, networks, placement, limits and update policy of a running service in a rolling way, with the command to roll back.",
    "បង្កើត docker service update ដើម្បីផ្លាស់ប្តូរ image ច្រក បណ្តាញ ការកំណត់ទីតាំង ដែនកំណត់ និងគោលនយោបាយ update នៃ service ដែលកំពុងដំណើរការតាមរបៀប rolling ជាមួយពាក្យបញ្ជា rollback។",
  ],
  use: ["Use it to roll out a new image version.", "ប្រើវាដើម្បី rollout កំណែ image ថ្មី។"],
  limit: lim(
    "--force restarts every task even without a change: it is off unless you tick it. Port, network and secret options are added (-add), existing ones are not removed. Run on a manager.",
    "--force ចាប់ផ្តើមគ្រប់ task ឡើងវិញទោះគ្មានការផ្លាស់ប្តូរ៖ វាបិទលុះត្រាតែអ្នកធីក។ ជម្រើសច្រក បណ្តាញ និង secret ត្រូវបានបន្ថែម (-add) ដែលមានស្រាប់មិនត្រូវបានលុបទេ។ ដំណើរការលើ manager។",
    "generated",
  ),
  options: [
    ...serviceOptions.filter((x) => !["mode", "replicas", "restartCondition", "env", "mounts"].includes(x.name)),
    bo("force", false, "Force a restart of all tasks (--force).", "បង្ខំចាប់ផ្តើមគ្រប់ task ឡើងវិញ (--force)។"),
    bo(
      "registryAuth",
      false,
      "Send registry credentials to the nodes (--with-registry-auth).",
      "ផ្ញើព័ត៌មានសម្ងាត់ registry ទៅ node (--with-registry-auth)។",
    ),
    shellOpt,
  ],
  samples: [
    {},
    {
      name: "api",
      image: "ghcr.io/acme/api:1.3.0",
      parallelism: 2,
      delay: "30s",
      failureAction: "rollback",
      force: true,
      registryAuth: true,
      shell: "powershell",
    },
  ],
  related: ["docker-swarm-service-rollback-generator", "docker-swarm-rolling-update-generator", "docker-swarm-service-generator"],
  refs: SWARM_REFS,
  run: (o) => {
    const s = readService(o);
    const f = o.str("shell", "bash") as Flavor;
    const cmd = serviceCommand(
      s,
      f,
      "update",
      ["docker service update", `--image ${q(f)(s.image)}`],
      [
        ...(o.bool("registryAuth", false) ? ["--with-registry-auth"] : []),
        ...(o.bool("force", false) ? ["--force"] : []),
        "--detach=false",
        s.name,
      ],
    );
    return out(
      `${cmd}\n\n# Watch: docker service ps ${s.name}\n# Undo: docker service rollback ${s.name}\n`,
      `service-update-${s.name}.${f === "bash" ? "sh" : "ps1"}`,
      {},
      T,
    );
  },
});

const scale = tool({
  kh: "ឧបករណ៍បង្កើតការ Scale Docker Swarm Service",
  ov: [
    "Generates docker service scale for one or more services (name=replicas per line) and warns about scaling to zero or to very large numbers.",
    "បង្កើត docker service scale សម្រាប់ service មួយ ឬច្រើន (name=replicas មួយក្នុងមួយបន្ទាត់) ហើយព្រមានអំពីការ scale ទៅសូន្យ ឬលេខធំណាស់។",
  ],
  use: ["Use it to add capacity before a peak or reduce it afterwards.", "ប្រើវាដើម្បីបន្ថែមសមត្ថភាពមុនពេលកំពូល ឬកាត់បន្ថយក្រោយ។"],
  limit: lim(
    "Scaling needs free resources on the nodes: tasks stay pending if reservations do not fit. Global services cannot be scaled.",
    "ការ scale ត្រូវការធនធានទំនេរលើ node៖ task នៅរង់ចាំបើការកក់មិនសម។ service global មិនអាច scale បានទេ។",
    "generated",
  ),
  input: true,
  options: [inputD("One per line: name=replicas, for example web=5.", "មួយក្នុងមួយបន្ទាត់៖ name=replicas ឧទាហរណ៍ web=5។"), shellOpt],
  samples: [{ input: "web=5\napi=3" }, { input: "worker=0", shell: "powershell" }],
  related: ["docker-swarm-service-update-generator", "docker-swarm-resource-limit-generator"],
  refs: SWARM_REFS,
  run: (o, text) => {
    const f = o.str("shell", "bash") as Flavor;
    const pairs = items(text.replace(/\r?\n/g, ","), 50).map((l) => {
      const m = /^([A-Za-z0-9][A-Za-z0-9_.-]{0,63})=(\d{1,4})$/.exec(l);
      if (!m) invalid(`scale: ${l.slice(0, 40)}`);
      return [m![1], Number(m![2])] as const;
    });
    if (!pairs.length) invalid("no service");
    const L = [`docker service scale ${pairs.map(([n, r]) => `${q(f)(`${n}=${r}`)}`).join(" ")}`, ""];
    for (const [n, r] of pairs) {
      if (r === 0) L.push(`# ${n}: 0 replicas stops the service completely (it stays defined).`);
      if (r > 100) L.push(`# ${n}: ${r} replicas is large: check node capacity first.`);
    }
    L.push("# Check: docker service ls");
    return out(L.join("\n"), "service-scale.sh", {}, T);
  },
});

const rollbackSvc = tool({
  kh: "ឧបករណ៍បង្កើត Rollback Docker Swarm Service",
  ov: [
    "Generates docker service rollback and the read-only commands to see what the previous spec was and whether the rollback finished.",
    "បង្កើត docker service rollback និងពាក្យបញ្ជាអានតែប៉ុណ្ណោះដើម្បីមើលថាតើ spec មុនជាអ្វី និងថា rollback បានបញ្ចប់ឬនៅ។",
  ],
  use: [
    "Use it when a rolling update goes wrong and the automatic rollback did not trigger.",
    "ប្រើវាពេលការធ្វើបច្ចុប្បន្នភាព rolling ខុស ហើយ rollback ស្វ័យប្រវត្តិមិនដំណើរការ។",
  ],
  limit: lim(
    "Swarm keeps only one previous spec: a second rollback goes back to the failed version. Data changes made by the new version are not undone.",
    "Swarm រក្សាតែ spec មុនមួយ៖ rollback ទីពីរត្រឡប់ទៅកំណែដែលបរាជ័យ។ ការផ្លាស់ប្តូរទិន្នន័យដែលធ្វើដោយកំណែថ្មីមិនត្រូវបានលុបចោលទេ។",
    "generated",
  ),
  options: [
    tx("name", "web", "Service name.", "ឈ្មោះ service។"),
    nu("parallelism", 1, 0, 100, "Tasks rolled back at once.", "task ដែល rollback ក្នុងពេលតែមួយ។"),
  ],
  samples: [{}, { name: "api", parallelism: 2 }],
  related: ["docker-swarm-service-update-generator", "docker-rollback-script-generator", "docker-swarm-troubleshooting-tool"],
  refs: SWARM_REFS,
  run: (o) => {
    const n = ident(o.str("name", "web")!, "name");
    const L = [
      `# Before: what is the current and previous spec?`,
      `docker service inspect --format '{{.Spec.TaskTemplate.ContainerSpec.Image}} (previous: {{if .PreviousSpec}}{{.PreviousSpec.TaskTemplate.ContainerSpec.Image}}{{else}}none{{end}})' ${n}`,
      "",
      `docker service update --rollback --rollback-parallelism ${o.int("parallelism", 1, 0, 100)} --detach=false ${n}`,
      "",
      `# After: docker service ps ${n}; docker service inspect --format '{{.UpdateStatus.State}}' ${n}`,
    ];
    return out(L.join("\n"), "service-rollback.sh", {}, T);
  },
});

// ------------------------------------------------------------------------------------------------- stacks
const stackGen = tool({
  kh: "ឧបករណ៍បង្កើតឯកសារ Docker Swarm Stack",
  ov: [
    "Generates a Compose Specification stack file for docker stack deploy with the deploy section (replicas, limits, placement, update and rollback policy), an overlay network, external secrets and named volumes.",
    "បង្កើតឯកសារ stack តាម Compose Specification សម្រាប់ docker stack deploy ជាមួយផ្នែក deploy (replicas ដែនកំណត់ ការកំណត់ទីតាំង គោលនយោបាយ update និង rollback) បណ្តាញ overlay secrets ខាងក្រៅ និង volume ដែលមានឈ្មោះ។",
  ],
  use: [
    "Use it to describe a whole service in one file instead of long docker service commands.",
    "ប្រើវាដើម្បីពិពណ៌នា service ទាំងមូលក្នុងឯកសារតែមួយ ជំនួសពាក្យបញ្ជា docker service វែង។",
  ],
  limit: lim(
    "Not deployed here: validate with docker stack config -c file. Secrets are declared external, so they must be created in the swarm first. Compose keys that stack deploy ignores (build, container_name, depends_on) are not generated.",
    "មិនបាន deploy នៅទីនេះទេ៖ ផ្ទៀងផ្ទាត់ជាមួយ docker stack config -c file។ secrets ត្រូវបានប្រកាសជាខាងក្រៅ ដូច្នេះត្រូវបង្កើតក្នុង swarm ជាមុន។ key Compose ដែល stack deploy មិនអើពើ (build container_name depends_on) មិនត្រូវបានបង្កើតទេ។",
    "generated",
  ),
  options: serviceOptions
    .filter((x) => x.name !== "restartCondition")
    .concat([se("restartCondition", ["any", "on-failure", "none"], "any", "Task restart condition.", "លក្ខខណ្ឌចាប់ផ្តើម task ឡើងវិញ។")]),
  samples: [
    {},
    {
      name: "api",
      image: "ghcr.io/acme/api:1.2.0",
      ports: "443:8443",
      network: "appnet",
      constraints: "node.role==worker",
      limitCpu: "0.5",
      limitMemory: "256M",
      healthCmd: "curl -fsS http://localhost:8443/health || exit 1",
      secrets: "db_password",
      mounts: "apidata:/var/lib/api",
    },
  ],
  related: ["docker-swarm-stack-validator", "docker-swarm-stack-deployment-generator", "docker-swarm-service-generator"],
  refs: ["swarm", "compose-spec", "compose-file"],
  run: (o) => {
    const s = readService(o);
    const doc: Json = { name: s.name, services: { [s.name]: serviceCompose(s) } };
    const named = [...new Set(s.mounts.map((m) => m.split(":")[0]).filter((v) => !v.startsWith("/") && !v.startsWith(".")))];
    if (named.length) doc.volumes = Object.fromEntries(named.map((v) => [v, {}]));
    if (s.networks.length) doc.networks = Object.fromEntries(s.networks.map((n) => [n, { driver: "overlay" }]));
    if (s.secrets.length) doc.secrets = Object.fromEntries(s.secrets.map((x) => [x, { external: true }]));
    if (s.configs.length) doc.configs = Object.fromEntries(s.configs.map((x) => [x, { external: true }]));
    delete doc.name;
    return out(
      `# Deploy: docker stack deploy -c stack.yaml --with-registry-auth ${s.name}\n${stringifyCompose(doc)}`,
      "stack.yaml",
      {},
      "text/yaml",
    );
  },
});

const IGNORED: [string, string][] = [
  ["build", "build is ignored by docker stack deploy: build and push the image first."],
  ["container_name", "container_name is ignored: swarm names tasks itself."],
  ["depends_on", "depends_on is ignored: start order is not enforced, make the app retry its connections."],
  ["restart", "restart is ignored: use deploy.restart_policy."],
  ["links", "links is ignored: use shared networks."],
  ["network_mode", "network_mode is ignored."],
  ["cap_add", "cap_add is not supported by older engines in stack deploy; check your version."],
  ["devices", "devices is ignored by stack deploy."],
  ["security_opt", "security_opt is ignored by stack deploy."],
  ["privileged", "privileged is not supported by stack deploy."],
];
const stackValidator = tool({
  kh: "ឧបករណ៍ផ្ទៀងផ្ទាត់ឯកសារ Docker Swarm Stack",
  ov: [
    "Checks a stack file against what docker stack deploy actually supports: ignored keys (build, container_name, depends_on, restart), missing deploy and health settings, bind mounts with several replicas, latest tags and inline secrets.",
    "ពិនិត្យឯកសារ stack ធៀបនឹងអ្វីដែល docker stack deploy គាំទ្រពិតប្រាកដ៖ key ដែលត្រូវបានមិនអើពើ (build container_name depends_on restart) ខ្វះ deploy និងការកំណត់សុខភាព bind mount ជាមួយ replica ច្រើន tag latest និង secret ក្នុងបន្ទាត់។",
  ],
  use: [
    "Use it before docker stack deploy to catch a Compose file that will silently lose settings.",
    "ប្រើវាមុន docker stack deploy ដើម្បីចាប់ឯកសារ Compose ដែលនឹងបាត់ការកំណត់ដោយស្ងាត់។",
  ],
  limit: lim(
    "A static check of the file with the shared Compose parser; the list of ignored keys follows the Docker documentation for the current engine. docker stack config -c is the authority. Values of secret-looking variables are never shown.",
    "ការត្រួតពិនិត្យឋិតិវន្តនៃឯកសារជាមួយ parser Compose រួម៖ បញ្ជី key ដែលមិនអើពើតាមឯកសារ Docker សម្រាប់ engine បច្ចុប្បន្ន។ docker stack config -c គឺជាអ្នកសម្រេច។ តម្លៃអថេរដែលមើលទៅដូច secret មិនត្រូវបានបង្ហាញទេ។",
    "pasted",
  ),
  sensitive: true,
  input: true,
  options: [inputD("Paste the stack (Compose) file.", "បិទភ្ជាប់ឯកសារ stack (Compose)។")],
  samples: [
    {
      input:
        "services:\n  web:\n    image: nginx:latest\n    build: .\n    container_name: web\n    restart: always\n    depends_on: [db]\n    ports: ['80:80']\n    volumes:\n      - ./html:/usr/share/nginx/html\n    environment:\n      DB_PASSWORD: hunter2\n    deploy:\n      replicas: 3\n  db:\n    image: postgres:17\n",
    },
    {
      input:
        "services:\n  api:\n    image: ghcr.io/acme/api:1.2.0\n    healthcheck:\n      test: [CMD, curl, -f, http://localhost/]\n    deploy:\n      replicas: 2\n      resources:\n        limits: { cpus: '0.5', memory: 256M }\n      update_config: { order: start-first, failure_action: rollback }\n      restart_policy: { condition: on-failure }\n",
    },
  ],
  related: ["docker-swarm-stack-generator", "docker-swarm-configuration-analyzer", "docker-swarm-stack-deployment-generator"],
  refs: ["swarm", "compose-spec", "compose-file"],
  run: (_o, text) => {
    const c = parseCompose(text);
    const svcs = servicesOf(c);
    const L = [`# ${pick(["Swarm stack check", "ការត្រួតពិនិត្យ stack Swarm"])}`, ""];
    const hits: string[] = [];
    if (Object.hasOwn(c, "version")) hits.push("warning: top-level version is obsolete in the Compose Specification.");
    for (const [name, raw] of Object.entries(svcs)) {
      const s = obj(raw);
      const dep = obj(s.deploy);
      for (const [k, why] of IGNORED) if (Object.hasOwn(s, k)) hits.push(`warning: ${name}: ${why}`);
      const img = str(s.image);
      if (!img) hits.push(`error: ${name}: no image (stack deploy cannot build).`);
      else if (!/[:@]/.test(img.split("/").pop() ?? "") || /:latest$/.test(img))
        hits.push(`warning: ${name}: image ${img} has no fixed version.`);
      if (!Object.keys(dep).length) hits.push(`info: ${name}: no deploy section (1 replica, no limits, no update policy).`);
      else {
        if (!obj(dep.resources).limits) hits.push(`info: ${name}: no resource limits.`);
        if (!dep.update_config) hits.push(`info: ${name}: no update_config (default stop-first, no automatic rollback).`);
      }
      if (!s.healthcheck) hits.push(`info: ${name}: no healthcheck: updates cannot wait for healthy tasks.`);
      const reps = num(dep.replicas) ?? 1;
      const vols = Array.isArray(s.volumes) ? s.volumes : [];
      for (const v of vols) {
        const src = typeof v === "string" ? v.split(":")[0] : str(obj(v).source);
        if (src.startsWith("/") || src.startsWith("."))
          hits.push(
            `warning: ${name}: bind mount ${src}: tasks may run on any node, and the path must exist on all of them${reps > 1 ? " (and replicas would share it)" : ""}.`,
          );
      }
      const env = s.environment;
      const keys = Array.isArray(env) ? env.map((e) => String(e).split("=")[0]) : Object.keys(obj(env));
      for (const k of keys)
        if (/pass|secret|token|key|credential/i.test(k) && !/_FILE$/.test(k))
          hits.push(`error: ${name}: environment variable ${k} looks like a secret (value not shown): use a swarm secret and ${k}_FILE.`);
      for (const p of Array.isArray(s.ports) ? s.ports : [])
        if (typeof p === "string" && /^\d+:\d+$/.test(p)) hits.push(`info: ${name}: port ${p} uses the routing mesh on every node.`);
    }
    for (const i of lintCompose(c)
      .filter((x) => x.severity === "error")
      .slice(0, 20))
      hits.push(`error: ${i.message}`);
    if (!hits.length) L.push(pick(["No problems found by these checks.", "មិនរកឃើញបញ្ហាដោយការត្រួតពិនិត្យទាំងនេះទេ។"]));
    L.push(...hits.map((h) => `- ${h}`));
    return out(L.join("\n"), "stack-check.md", { findings: hits.length }, "text/markdown");
  },
});

const stackDeploy = tool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីប Deploy Docker Swarm Stack",
  ov: [
    "Generates a script that previews the resolved stack (docker stack config), deploys it with docker stack deploy and shows the services. --prune is only added when you tick it and confirm.",
    "បង្កើតស្គ្រីបដែលមើលជាមុន stack ដែលដោះស្រាយ (docker stack config) deploy វាជាមួយ docker stack deploy ហើយបង្ហាញ service។ --prune ត្រូវបានបន្ថែមតែពេលអ្នកធីក និងបញ្ជាក់។",
  ],
  use: [
    "Use it for repeatable stack deployments from a manager or a pipeline.",
    "ប្រើវាសម្រាប់ការ deploy stack ដែលអាចធ្វើឡើងវិញពី manager ឬ pipeline។",
  ],
  limit: lim(
    "--prune removes services that are no longer in the file. docker stack config needs Docker 20.10 or newer. Run on a manager.",
    "--prune លុប service ដែលលែងមានក្នុងឯកសារ។ docker stack config ត្រូវការ Docker 20.10 ឬថ្មីជាង។ ដំណើរការលើ manager។",
    "generated",
    "destructive",
  ),
  options: [
    tx("stack", "shop", "Stack name.", "ឈ្មោះ stack។"),
    tx("file", "stack.yaml", "Stack file path.", "ផ្លូវឯកសារ stack។"),
    bo(
      "registryAuth",
      true,
      "Send registry credentials to the nodes (--with-registry-auth).",
      "ផ្ញើព័ត៌មានសម្ងាត់ registry ទៅ node (--with-registry-auth)។",
    ),
    bo("prune", false, "Remove services that are no longer in the file (--prune).", "លុប service ដែលលែងមានក្នុងឯកសារ (--prune)។"),
    bo("confirm", false, "I understand --prune removes services.", "ខ្ញុំយល់ថា --prune លុប service។"),
    shellOpt,
  ],
  samples: [{}, { stack: "api", file: "deploy/api.yaml", prune: true, confirm: true, shell: "powershell" }],
  related: ["docker-swarm-stack-generator", "docker-swarm-stack-validator", "docker-swarm-service-rollback-generator"],
  refs: SWARM_REFS,
  run: (o) => {
    const f = o.str("shell", "bash") as Flavor;
    const stack = ident(o.str("stack", "shop")!, "stack");
    const file = oneLine(o.str("file", "stack.yaml")!, "file", 200);
    if (/["'`$]/.test(file)) invalid("file");
    const prune = o.bool("prune", false);
    if (prune && !o.bool("confirm", false)) invalid("tick the confirmation to use --prune");
    const sc = new Script(f, `Deploy stack ${stack}`);
    sc.comment("Preview: the file with variables resolved (read-only).");
    sc.docker("stack", "config", "-c", file);
    if (prune)
      sc.comment("--prune removes services that are not in the file. Compare docker stack services first.").docker(
        "stack",
        "services",
        stack,
      );
    sc.docker(
      "stack",
      "deploy",
      "-c",
      file,
      ...(o.bool("registryAuth", true) ? ["--with-registry-auth"] : []),
      ...(prune ? ["--prune"] : []),
      "--detach=false",
      stack,
    );
    sc.docker("stack", "services", stack);
    return out(sc.toString(), `stack-deploy.${f === "bash" ? "sh" : "ps1"}`, {}, T);
  },
});

export const swarmTools: Record<string, DockerTool> = {
  "docker-swarm-initialization-command-generator": init,
  "docker-swarm-join-command-generator": join,
  "docker-swarm-node-configuration-generator": nodeCfg,
  "docker-swarm-node-inspect-analyzer": nodeInspect,
  "docker-swarm-service-generator": svcCreate,
  "docker-swarm-service-update-generator": svcUpdate,
  "docker-swarm-service-scale-generator": scale,
  "docker-swarm-service-rollback-generator": rollbackSvc,
  "docker-swarm-stack-generator": stackGen,
  "docker-swarm-stack-validator": stackValidator,
  "docker-swarm-stack-deployment-generator": stackDeploy,
  ...swarmMore,
};
