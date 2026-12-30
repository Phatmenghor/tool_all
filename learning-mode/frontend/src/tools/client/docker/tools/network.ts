/* Docker Tools: networking generators (agent B). Everything is text generation: no daemon, no network access. */
import {
  O,
  bo,
  block,
  warn,
  cmt,
  dockerName,
  fail,
  doc,
  join,
  line,
  lim,
  listOpt,
  mk,
  nu,
  out,
  plain,
  se,
  shellOf,
  ta,
  tx,
  yq,
  type DockerTool,
  type Shell,
} from "../core/b-kit";
import { containsAddr, parseAddr, parseCidr, parsePort } from "../core/b-net";
import { composeNetwork, createCommand, readNet, type NetSpec } from "../core/b-netspec";
import { networkMoreTools } from "./network-more";

const NET_REFS = ["networking", "cli-reference"];
const DRIVERS = ["bridge", "overlay", "macvlan", "ipvlan", "host", "none"] as const;

const NAME = tx(
  "name",
  "appnet",
  "Network name (letters, digits, underscore, dot and hyphen).",
  "ឈ្មោះបណ្តាញ (អក្សរ ខ្ទង់ underscore ចុច និង hyphen)។",
);
const SUBNET = tx(
  "subnet",
  "",
  "Subnet in CIDR form, for example 172.28.0.0/16. Leave empty to let Docker pick one from its default pools.",
  "Subnet ជាទម្រង់ CIDR ឧទាហរណ៍ 172.28.0.0/16។ ទុកទទេដើម្បីឲ្យ Docker ជ្រើសពី pool លំនាំដើម។",
);
const GATEWAY = tx(
  "gateway",
  "",
  "Gateway address inside the subnet (usually the first host address).",
  "អាសយដ្ឋាន gateway ក្នុង subnet (ជាទូទៅជាអាសយដ្ឋាន host ដំបូង)។",
);
const IPRANGE = tx(
  "ipRange",
  "",
  "Sub-range of the subnet that Docker may hand out to containers (CIDR).",
  "ជួរតូចក្នុង subnet ដែល Docker អាចចែកឲ្យ container (CIDR)។",
);
const IPV6 = tx(
  "ipv6Subnet",
  "",
  "Optional IPv6 subnet; turns IPv6 on for the network (use a ULA such as fd00:dead:beef::/64).",
  "IPv6 subnet ជាជម្រើស៖ បើក IPv6 សម្រាប់បណ្តាញ (ប្រើ ULA ដូច fd00:dead:beef::/64)។",
);
const INTERNAL = bo(
  "internal",
  false,
  "Internal network: containers cannot reach the outside world.",
  "បណ្តាញខាងក្នុង៖ container មិនអាចទៅដល់ពិភពខាងក្រៅបានទេ។",
);
const ATTACH = bo(
  "attachable",
  false,
  "Allow standalone containers to attach (needed for overlay networks used with docker run).",
  "អនុញ្ញាតឲ្យ container ឯករាជ្យភ្ជាប់ (ត្រូវការសម្រាប់ overlay ដែលប្រើជាមួយ docker run)។",
);
const MTU = nu("mtu", 0, 0, 9216, "MTU of the network; 0 keeps Docker's default (1500).", "MTU នៃបណ្តាញ៖ 0 រក្សាលំនាំដើមរបស់ Docker (1500)។");
const LABELS = ta("labels", "Labels, one key=value per line.", "ស្លាក មួយ key=value ក្នុងមួយបន្ទាត់។");
const PARENT = tx(
  "parent",
  "eth0",
  "Host interface the network is attached to (eth0, ens18, Ethernet). VLAN: eth0.10.",
  "ចំណុចប្រទាក់ host ដែលបណ្តាញភ្ជាប់ (eth0, ens18)។ VLAN៖ eth0.10។",
);
const common = [NAME, SUBNET, GATEWAY, IPRANGE, IPV6, INTERNAL, ATTACH, MTU, LABELS, O.shell];

const previewBlock = (shell: Shell, name: string): string =>
  join(
    cmt("Read-only checks before you create it (nothing here changes state):"),
    `${line(shell, "docker", "network", "ls", "--filter", `name=${name}`)}`,
    line(shell, "docker", "network", "inspect", name) +
      (shell === "bash"
        ? " >/dev/null 2>&1 && echo 'already exists' || echo 'free'"
        : " *> $null; if ($?) { 'already exists' } else { 'free' }"),
  );

/** Complete text for a network generator: command, compose block, checks and notes. */
function netOutput(shell: Shell, s: NetSpec, notes: string[], external = false, extra = ""): string {
  return join(
    doc(shell, `Docker ${s.driver} network "${s.name}"`, "Linux, macOS, Windows (Docker Desktop, WSL2)"),
    previewBlock(shell, s.name),
    !external && join(cmt("Create the network:"), createCommand(shell, s)),
    extra,
    cmt("Compose Specification equivalent (add to your compose file):"),
    composeNetwork(s, external),
    cmt("Verify:"),
    line(shell, "docker", "network", "inspect", s.name),
    notes.length > 0 && cmt("Notes:", ...notes.map((n) => `- ${n}`)),
  );
}

const SUB: [string, string] = ["172.28.0.0/16", "172.28.0.1"];

const common2 = {
  rel: ["docker-network-create-command-generator", "docker-network-configuration-validator", "docker-network-subnet-calculator"],
  refs: NET_REFS,
};

export const networkTools: Record<string, DockerTool> = {
  "docker-network-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់បណ្តាញ Docker",
    ov: [
      "Builds a complete network definition for any driver: the docker network create command, the Compose networks block and verification commands.",
      "បង្កើតនិយមន័យបណ្តាញពេញលេញសម្រាប់ driver ណាក៏បាន៖ ពាក្យបញ្ជា docker network create, ប្លុក networks របស់ Compose និងពាក្យបញ្ជាផ្ទៀងផ្ទាត់។",
    ],
    use: [
      "Use it when you design a user-defined network with a fixed subnet, gateway or IPv6 and want the command and the compose file to agree.",
      "ប្រើវាពេលអ្នករចនាបណ្តាញកំណត់ដោយអ្នកប្រើ ដែលមាន subnet, gateway ឬ IPv6 ថេរ ហើយចង់ឲ្យពាក្យបញ្ជា និងឯកសារ compose ស្របគ្នា។",
    ],
    lim: lim(
      "gen",
      "Subnets are checked for syntax and containment only; overlap with your real LAN or VPN is not known here (use the IP conflict detector).",
      "Subnet ត្រូវបានពិនិត្យតែវាក្យសម្ព័ន្ធ និងការមាននៅក្នុងប៉ុណ្ណោះ ការជាន់គ្នាជាមួយ LAN ឬ VPN ពិតមិនស្គាល់នៅទីនេះទេ (ប្រើឧបករណ៍រកការជាន់ IP)។",
    ),
    input: false,
    opts: [
      se(
        "driver",
        DRIVERS.filter((d) => d !== "host" && d !== "none"),
        "bridge",
        "Network driver.",
        "Driver បណ្តាញ។",
      ),
      ...common,
    ],
    s: [
      { name: "appnet", driver: "bridge", subnet: SUB[0], gateway: SUB[1] },
      {
        name: "backend",
        driver: "bridge",
        subnet: "172.30.0.0/24",
        ipRange: "172.30.0.128/25",
        ipv6Subnet: "fd00:dead:beef::/64",
        internal: true,
        labels: "team=payments",
        shell: "powershell",
      },
    ],
    ...common2,
    run: (o) => {
      const s = readNet(o, o.choice("driver", ["bridge", "overlay", "macvlan", "ipvlan"] as const, "bridge"));
      const notes =
        s.driver === "overlay"
          ? ["Overlay networks need Swarm mode (docker swarm init)."]
          : s.driver === "bridge"
            ? []
            : ["Set parent and mode with the dedicated macvlan/ipvlan generators."];
      return out(netOutput(o.choice("shell", ["bash", "powershell"] as const, "bash"), s, notes), "docker-network.sh");
    },
  }),

  "docker-network-create-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា docker network create",
    ov: [
      "Writes one docker network create command with the flags you choose, quoted for bash or PowerShell.",
      "សរសេរពាក្យបញ្ជា docker network create មួយជាមួយទង់ដែលអ្នកជ្រើស ដោយដាក់សញ្ញាសម្រាប់ bash ឬ PowerShell។",
    ],
    use: [
      "Use it for a quick, correct create command without remembering flag names such as --ip-range and --opt.",
      "ប្រើវាសម្រាប់ពាក្យបញ្ជាបង្កើតត្រឹមត្រូវយ៉ាងឆាប់ ដោយមិនចាំឈ្មោះទង់ដូច --ip-range និង --opt។",
    ],
    lim: lim(
      "gen",
      "Only the command is produced; use the configuration generator when you also need the Compose block.",
      "ផលិតតែពាក្យបញ្ជាប៉ុណ្ណោះ ប្រើកម្មវិធីបង្កើតការកំណត់ពេលអ្នកត្រូវការប្លុក Compose ផងដែរ។",
    ),
    input: false,
    opts: [
      se(
        "driver",
        ["bridge", "overlay"],
        "bridge",
        "Network driver (macvlan and ipvlan have their own generators).",
        "Driver បណ្តាញ (macvlan និង ipvlan មានកម្មវិធីបង្កើតផ្ទាល់ខ្លួន)។",
      ),
      ...common,
    ],
    s: [
      { name: "web", driver: "bridge" },
      {
        name: "db-net",
        driver: "bridge",
        subnet: "10.77.0.0/24",
        gateway: "10.77.0.1",
        internal: true,
        labels: "env=prod\nowner=ops",
        shell: "powershell",
      },
    ],
    rel: [
      "docker-network-configuration-generator",
      "docker-network-connect-command-generator",
      "docker-network-disconnect-command-generator",
    ],
    refs: NET_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const s = readNet(o, o.choice("driver", ["bridge", "overlay"] as const, "bridge"));
      return out(join(doc(shell, `Create network ${s.name}`, "Linux, macOS, Windows"), createCommand(shell, s)), "network-create.sh");
    },
  }),

  "docker-network-connect-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា docker network connect",
    ov: [
      "Builds docker network connect with a static IP, aliases and links, plus the check command.",
      "បង្កើត docker network connect ជាមួយ IP ថេរ alias និង link ព្រមទាំងពាក្យបញ្ជាត្រួតពិនិត្យ។",
    ],
    use: [
      "Use it to attach a running container to a second network, for example to let a proxy reach a backend.",
      "ប្រើវាដើម្បីភ្ជាប់ container ដែលកំពុងដំណើរការទៅបណ្តាញទីពីរ ឧទាហរណ៍ឲ្យ proxy ទៅដល់ backend។",
    ],
    lim: lim(
      "gen",
      "A static --ip only works on a user-defined network with a subnet; the address is not checked against what is already in use.",
      "--ip ថេរដំណើរការតែលើបណ្តាញកំណត់ដោយអ្នកប្រើដែលមាន subnet ប៉ុណ្ណោះ អាសយដ្ឋានមិនត្រូវបានពិនិត្យថាកំពុងប្រើឬអត់ទេ។",
    ),
    input: false,
    opts: [
      tx("network", "appnet", "Network to join.", "បណ្តាញដែលត្រូវចូលរួម។"),
      tx("container", "web", "Container name or ID.", "ឈ្មោះ ឬ ID របស់ container។"),
      tx("ip", "", "Static IPv4 address (optional).", "អាសយដ្ឋាន IPv4 ថេរ (ជាជម្រើស)។"),
      tx("aliases", "", "Network aliases, comma separated.", "alias បណ្តាញ ផ្តាច់ដោយក្បៀស។"),
      O.shell,
    ],
    s: [
      { network: "appnet", container: "web" },
      { network: "backend", container: "api", ip: "172.30.0.10", aliases: "api,api.internal", shell: "powershell" },
    ],
    rel: ["docker-network-disconnect-command-generator", "docker-static-ip-configuration-generator", "docker-network-alias-generator"],
    refs: NET_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const net = dockerName("network", o.str("network", "appnet") ?? "");
      const ctr = dockerName("container", o.str("container", "web") ?? "");
      const ip = (o.str("ip", "") ?? "").trim();
      if (ip) {
        const a = parseAddr(ip);
        if (!a) fail("bBadValue", { name: "ip", detail: "not an IP address" });
      }
      const aliases = listOpt(o, "aliases").map((a) => dockerName("aliases", a));
      return out(
        join(
          doc(shell, `Connect ${ctr} to ${net}`, "Linux, macOS, Windows"),
          cmt("Read-only check: which networks is the container on now?"),
          line(shell, "docker", "inspect", "--format", "{{json .NetworkSettings.Networks}}", ctr),
          block(
            shell,
            ["docker", "network", "connect"],
            [ip && (parseAddr(ip)?.v === 6 ? ["--ip6", ip] : ["--ip", ip]), ...aliases.map((a) => ["--alias", a])],
            [net, ctr],
          ),
          cmt("Verify:"),
          line(shell, "docker", "network", "inspect", "--format", "{{range .Containers}}{{.Name}} {{.IPv4Address}}{{println}}{{end}}", net),
        ),
        "network-connect.sh",
      );
    },
  }),

  "docker-network-disconnect-command-generator": mk({
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា docker network disconnect",
    ov: [
      "Builds docker network disconnect with a preview of the container's current networks. The force flag is added only when you tick the confirmation.",
      "បង្កើត docker network disconnect ជាមួយការមើលជាមុននូវបណ្តាញបច្ចុប្បន្នរបស់ container។ ទង់ force ត្រូវបានបន្ថែមតែពេលអ្នកធីកការបញ្ជាក់ប៉ុណ្ណោះ។",
    ],
    use: [
      "Use it to detach a container from a network without removing the container.",
      "ប្រើវាដើម្បីផ្តាច់ container ពីបណ្តាញដោយមិនលុប container។",
    ],
    lim: lim(
      "destroy",
      "Disconnecting cuts live connections of that container on that network at once; the last network of a container cannot be left empty on some setups.",
      "ការផ្តាច់កាត់ខ្សែតភ្ជាប់បច្ចុប្បន្នរបស់ container លើបណ្តាញនោះភ្លាមៗ។",
    ),
    input: false,
    opts: [
      tx("network", "appnet", "Network to leave.", "បណ្តាញដែលត្រូវចាកចេញ។"),
      tx("container", "web", "Container name or ID.", "ឈ្មោះ ឬ ID របស់ container។"),
      O.force,
      O.shell,
    ],
    s: [
      { network: "appnet", container: "web" },
      { network: "backend", container: "api", iUnderstand: true, shell: "powershell" },
    ],
    rel: ["docker-network-connect-command-generator", "docker-network-prune-command-generator", "docker-network-troubleshooting-tool"],
    refs: NET_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const net = dockerName("network", o.str("network", "appnet") ?? "");
      const ctr = dockerName("container", o.str("container", "web") ?? "");
      const force = o.bool("iUnderstand", false);
      return out(
        join(
          doc(shell, `Disconnect ${ctr} from ${net}`, "Linux, macOS, Windows"),
          warn(
            "This cuts every connection of the container on this network immediately.",
            "Other containers that reach it by name on this network lose access.",
          ),
          cmt("1. Read-only preview: who is on the network?"),
          line(shell, "docker", "network", "inspect", "--format", "{{range .Containers}}{{.Name}} {{.IPv4Address}}{{println}}{{end}}", net),
          cmt("2. The command (force flag only if you ticked the confirmation):"),
          line(shell, "docker", "network", "disconnect", ...(force ? ["--force"] : []), net, ctr),
          cmt("3. Undo: docker network connect " + net + " " + ctr),
        ),
        "network-disconnect.sh",
      );
    },
  }),

  "docker-bridge-network-generator": mk({
    kh: "កម្មវិធីបង្កើតបណ្តាញ Bridge របស់ Docker",
    ov: [
      "Generates a user-defined bridge network with the bridge driver options: bridge name, inter-container connectivity, masquerading and host binding.",
      "បង្កើតបណ្តាញ bridge កំណត់ដោយអ្នកប្រើជាមួយជម្រើស driver bridge៖ ឈ្មោះ bridge ការភ្ជាប់ container ទៅគ្នា masquerading និង host binding។",
    ],
    use: [
      "Use it for the default kind of network that most Compose projects need, when you want a stable bridge name or to turn off inter-container traffic.",
      "ប្រើវាសម្រាប់បណ្តាញប្រភេទលំនាំដើមដែលគម្រោង Compose ភាគច្រើនត្រូវការ ពេលចង់បាននឹងឈ្មោះ bridge ថេរ ឬបិទចរាចរណ៍រវាង container។",
    ],
    lim: lim(
      "gen",
      "Bridge options are Linux Engine options; on Docker Desktop the network lives inside a VM, so host-side bridge names are not visible on your host.",
      "ជម្រើស bridge គឺសម្រាប់ Linux Engine នៅលើ Docker Desktop បណ្តាញស្ថិតក្នុង VM ដូច្នេះឈ្មោះ bridge ខាង host មិនអាចមើលឃើញទេ។",
    ),
    input: false,
    opts: [
      ...common,
      tx(
        "bridgeName",
        "",
        "Linux bridge device name (max 15 characters), for example br-app.",
        "ឈ្មោះឧបករណ៍ bridge Linux (អតិបរមា ១៥ តួ) ឧទាហរណ៍ br-app។",
      ),
      bo("icc", true, "Allow containers on this bridge to talk to each other.", "អនុញ្ញាតឲ្យ container លើ bridge នេះនិយាយគ្នា។"),
      bo("masquerade", true, "NAT outbound traffic (ip-masquerade).", "NAT ចរាចរណ៍ចេញ (ip-masquerade)។"),
      tx(
        "hostBinding",
        "",
        "Default host IP for published ports, for example 127.0.0.1.",
        "IP host លំនាំដើមសម្រាប់ច្រកដែលបោះផ្សាយ ឧទាហរណ៍ 127.0.0.1។",
      ),
    ],
    s: [
      { name: "appnet", subnet: "172.28.0.0/16", gateway: "172.28.0.1" },
      {
        name: "isolated",
        subnet: "10.55.0.0/24",
        bridgeName: "br-isolated",
        icc: false,
        masquerade: false,
        hostBinding: "127.0.0.1",
        mtu: 1450,
        shell: "powershell",
      },
    ],
    ...common2,
    run: (o) => {
      const bn = (o.str("bridgeName", "") ?? "").trim();
      if (bn && !/^[A-Za-z0-9_.-]{1,15}$/.test(bn))
        fail("bBadValue", { name: "bridgeName", detail: "1 to 15 characters: letters, digits, _ . -" });
      const hb = (o.str("hostBinding", "") ?? "").trim();
      if (hb && !parseAddr(hb)) fail("bBadValue", { name: "hostBinding", detail: "not an IP address" });
      const opts: [string, string][] = [];
      if (bn) opts.push(["com.docker.network.bridge.name", bn]);
      if (!o.bool("icc", true)) opts.push(["com.docker.network.bridge.enable_icc", "false"]);
      if (!o.bool("masquerade", true)) opts.push(["com.docker.network.bridge.enable_ip_masquerade", "false"]);
      if (hb) opts.push(["com.docker.network.bridge.host_binding_ipv4", hb]);
      const s = readNet(o, "bridge", { opts });
      return out(
        netOutput(shellOf(o), s, [
          "The default bridge (docker0) has no automatic name resolution; a user-defined bridge like this one does.",
          "Disabling masquerade removes outbound NAT: containers can then only reach addresses you route yourself.",
        ]),
        "docker-bridge.sh",
      );
    },
  }),

  "docker-host-network-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់បណ្តាញ host របស់ Docker",
    ov: [
      "Writes the docker run flag and the Compose network_mode for host networking, with the limits that apply on each operating system.",
      "សរសេរទង់ docker run និង network_mode របស់ Compose សម្រាប់បណ្តាញ host ជាមួយដែនកំណត់លើប្រព័ន្ធប្រតិបត្តិការនីមួយៗ។",
    ],
    use: [
      "Use it when a service needs the host network stack, for example a network monitor, and you want to know what is lost.",
      "ប្រើវាពេលសេវាត្រូវការ network stack របស់ host ឧទាហរណ៍ឧបករណ៍តាមដានបណ្តាញ ហើយចង់ដឹងថាបាត់បង់អ្វី។",
    ],
    lim: lim(
      "gen",
      "Host mode removes network isolation, ports are not published (-p is ignored) and on Docker Desktop it attaches to the VM, not to your computer unless the host-networking setting is on.",
      "របៀប host លុបការញែកបណ្តាញ ច្រកមិនត្រូវបានបោះផ្សាយ (-p ត្រូវបានមិនអើពើ) ហើយលើ Docker Desktop វាភ្ជាប់ទៅ VM មិនមែនកុំព្យូទ័ររបស់អ្នកទេ លុះត្រាតែបើកការកំណត់ host networking។",
    ),
    input: false,
    opts: [
      tx("service", "monitor", "Service or container name.", "ឈ្មោះសេវា ឬ container។"),
      tx("image", "nginx:1.27", "Image to run.", "រូបភាពដែលត្រូវដំណើរការ។"),
      O.shell,
    ],
    s: [
      { service: "web", image: "nginx:1.27" },
      { service: "netmon", image: "nicolaka/netshoot:latest", shell: "powershell" },
    ],
    rel: ["docker-bridge-network-generator", "docker-port-mapping-generator", "docker-host-namespace-configuration-analyzer"],
    refs: NET_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const svc = dockerName("service", o.str("service", "web") ?? "");
      const img = plain("image", o.str("image", "nginx:1.27") ?? "");
      if (!img || /\s/.test(img)) fail("bBadValue", { name: "image", detail: "no spaces" });
      return out(
        join(
          doc(shell, `Host networking for ${svc}`, "Linux (full support); Docker Desktop (limited)"),
          cmt("docker run (the container shares the host network stack; -p flags are ignored):"),
          block(
            shell,
            ["docker", "run", "-d"],
            [
              ["--name", svc],
              ["--network", "host"],
            ],
            [img],
          ),
          cmt("Compose Specification equivalent:"),
          `services:\n  ${yq(svc)}:\n    image: ${yq(img)}\n    network_mode: host`,
          cmt(
            "Platform notes:",
            "- Linux: works as described; the container sees host interfaces and uses host ports directly.",
            "- Docker Desktop (macOS, Windows): host mode needs the 'Enable host networking' setting (Docker Desktop 4.34+); without it host mode attaches to the Linux VM, not your machine.",
            "- 'ports:' and --network-alias do not apply; services cannot be reached by name from other containers.",
            "- Security: no network isolation, any port the process opens is open on the host.",
          ),
        ),
        "docker-host-network.sh",
      );
    },
  }),

  "docker-overlay-network-generator": mk({
    kh: "កម្មវិធីបង្កើតបណ្តាញ Overlay របស់ Docker",
    ov: [
      "Generates an overlay network for Swarm with optional encryption, plus the swarm ports to open.",
      "បង្កើតបណ្តាញ overlay សម្រាប់ Swarm ជាមួយការអ៊ិនគ្រីបជាជម្រើស និងច្រក swarm ដែលត្រូវបើក។",
    ],
    use: [
      "Use it to connect containers across several Docker hosts in a Swarm cluster.",
      "ប្រើវាដើម្បីភ្ជាប់ container ឆ្លងកាត់ host Docker ច្រើនក្នុងចង្កោម Swarm។",
    ],
    lim: lim(
      "gen",
      "Overlay networks need an initialised Swarm and open ports 2377/tcp, 7946/tcp+udp and 4789/udp between nodes; encryption (IPsec) costs throughput and does not work for Windows nodes.",
      "បណ្តាញ overlay ត្រូវការ Swarm ដែលបានចាប់ផ្តើម និងច្រក 2377/tcp, 7946/tcp+udp និង 4789/udp បើករវាង node ការអ៊ិនគ្រីប (IPsec) ធ្វើឲ្យល្បឿនថយ ហើយមិនដំណើរការលើ node Windows ទេ។",
    ),
    input: false,
    opts: [
      ...common.filter((c) => c.name !== "mtu"),
      bo(
        "encrypted",
        false,
        "Encrypt overlay data-plane traffic (--opt encrypted).",
        "អ៊ិនគ្រីបចរាចរណ៍ data-plane របស់ overlay (--opt encrypted)។",
      ),
    ],
    s: [
      { name: "swarmnet", attachable: true },
      { name: "secure-net", subnet: "10.99.0.0/24", encrypted: true, shell: "powershell" },
    ],
    ...common2,
    run: (o) => {
      const s = readNet(o, "overlay", { opts: o.bool("encrypted", false) ? [["encrypted", "true"]] : [] });
      return out(
        netOutput(
          shellOf(o),
          s,
          [
            "Run 'docker swarm init' on the first manager before creating an overlay network.",
            "Open 2377/tcp (managers), 7946/tcp+udp and 4789/udp between all nodes.",
          ],
          false,
          join(cmt("Prerequisite check (read-only):"), line(shellOf(o), "docker", "info", "--format", "{{.Swarm.LocalNodeState}}")),
        ),
        "docker-overlay.sh",
      );
    },
  }),

  "docker-macvlan-network-generator": mk({
    kh: "កម្មវិធីបង្កើតបណ្តាញ Macvlan របស់ Docker",
    ov: [
      "Generates a macvlan network (bridge or 802.1Q VLAN) and, on request, the Linux commands for a host shim interface so the host can talk to its own containers.",
      "បង្កើតបណ្តាញ macvlan (bridge ឬ 802.1Q VLAN) ហើយតាមសំណើ បង្កើតពាក្យបញ្ជា Linux សម្រាប់ចំណុចប្រទាក់ shim ដើម្បីឲ្យ host និយាយជាមួយ container របស់ខ្លួនបាន។",
    ],
    use: [
      "Use it when containers must appear on the physical LAN with their own MAC and IP addresses.",
      "ប្រើវាពេល container ត្រូវបង្ហាញលើ LAN ពិតដោយមាន MAC និង IP ផ្ទាល់ខ្លួន។",
    ],
    lim: lim(
      "gen",
      "Macvlan works on Linux hosts with a wired NIC; Wi-Fi adapters, cloud VPCs and Docker Desktop usually do not support it. The host cannot reach macvlan containers directly without the shim.",
      "Macvlan ដំណើរការលើ host Linux ដែលមាន NIC ខ្សែ៖ អាដាប់ទ័រ Wi-Fi, cloud VPC និង Docker Desktop ជាធម្មតាមិនគាំទ្រទេ។ host មិនអាចទៅដល់ container macvlan ផ្ទាល់ដោយគ្មាន shim ទេ។",
    ),
    input: false,
    opts: [
      ...common.filter((c) => c.name !== "attachable" && c.name !== "mtu"),
      PARENT,
      se("mode", ["bridge", "private", "vepa", "passthru"], "bridge", "Macvlan mode.", "របៀប macvlan។"),
      bo("hostShim", false, "Also write the Linux commands for a host shim interface.", "សរសេរពាក្យបញ្ជា Linux សម្រាប់ចំណុចប្រទាក់ shim ផងដែរ។"),
      tx(
        "shimIp",
        "",
        "Address for the shim interface (must be unused in the subnet).",
        "អាសយដ្ឋានសម្រាប់ចំណុចប្រទាក់ shim (ត្រូវមិនប្រើក្នុង subnet)។",
      ),
    ],
    s: [
      { name: "lan", subnet: "192.168.1.0/24", gateway: "192.168.1.1", ipRange: "192.168.1.192/27", parent: "eth0" },
      {
        name: "vlan10",
        subnet: "10.10.0.0/24",
        gateway: "10.10.0.1",
        parent: "eth0.10",
        hostShim: true,
        shimIp: "10.10.0.250",
        ipRange: "10.10.0.192/27",
        shell: "powershell",
      },
    ],
    ...common2,
    run: (o) => {
      const s = readNet(o, "macvlan");
      if (!s.parent || !/^[A-Za-z0-9_.-]{1,15}$/.test(s.parent)) fail("bBadValue", { name: "parent", detail: "interface name expected" });
      if (!s.subnet) fail("bBadValue", { name: "subnet", detail: "macvlan needs the LAN subnet" });
      let extra = "";
      if (o.bool("hostShim", false)) {
        const sip = (o.str("shimIp", "") ?? "").trim();
        const a = parseAddr(sip);
        const sn = parseCidr(s.subnet);
        if (!a || a.v !== 4 || !sn || !containsAddr(sn, 4, a.n))
          fail("bBadValue", { name: "shimIp", detail: "IPv4 address inside the subnet expected" });
        const rng = s.ipRange || s.subnet;
        extra = join(
          cmt("Linux only: a macvlan shim so the host can reach its macvlan containers (not persistent across reboots):"),
          [
            `sudo ip link add macvlan-shim link ${s.parent} type macvlan mode bridge`,
            `sudo ip addr add ${sip}/32 dev macvlan-shim`,
            "sudo ip link set macvlan-shim up",
            `sudo ip route add ${rng} dev macvlan-shim`,
          ].join("\n"),
        );
      }
      return out(
        netOutput(
          shellOf(o),
          s,
          [
            "Reserve the --ip-range on your DHCP server so it is not handed to other devices.",
            "Promiscuous mode may have to be enabled on the NIC or virtual switch (VMware, Hyper-V, Proxmox).",
            "For 802.1Q use a VLAN sub-interface such as eth0.10 as parent.",
          ],
          false,
          extra,
        ),
        "docker-macvlan.sh",
      );
    },
  }),

  "docker-ipvlan-network-generator": mk({
    kh: "កម្មវិធីបង្កើតបណ្តាញ IPvlan របស់ Docker",
    ov: [
      "Generates an IPvlan network in L2 or L3 mode. L3 mode lists the routes your router needs.",
      "បង្កើតបណ្តាញ IPvlan ក្នុងរបៀប L2 ឬ L3។ របៀប L3 រាយបញ្ជីផ្លូវដែល router របស់អ្នកត្រូវការ។",
    ],
    use: [
      "Use it when the switch limits the number of MAC addresses per port, so macvlan is not an option.",
      "ប្រើវាពេល switch កំណត់ចំនួនអាសយដ្ឋាន MAC ក្នុងមួយច្រក ដូច្នេះ macvlan មិនអាចប្រើបាន។",
    ],
    lim: lim(
      "gen",
      "In L3 mode containers are not reachable until you add the routes shown; broadcast and multicast do not work there. Like macvlan it is Linux-only.",
      "ក្នុងរបៀប L3 container មិនអាចទៅដល់បានទេរហូតដល់អ្នកបន្ថែមផ្លូវដែលបង្ហាញ ហើយ broadcast និង multicast មិនដំណើរការទេ។ ដូច macvlan វាសម្រាប់តែ Linux។",
    ),
    input: false,
    opts: [
      ...common.filter((c) => c.name !== "attachable" && c.name !== "mtu"),
      PARENT,
      se("mode", ["l2", "l3"], "l2", "IPvlan mode.", "របៀប IPvlan។"),
    ],
    s: [
      { name: "ipv-l2", subnet: "192.168.5.0/24", gateway: "192.168.5.1", parent: "eth0", mode: "l2" },
      { name: "ipv-l3", subnet: "10.20.0.0/24", parent: "eth0", mode: "l3", shell: "powershell" },
    ],
    ...common2,
    run: (o) => {
      const s = readNet(o, "ipvlan");
      if (!s.parent || !/^[A-Za-z0-9_.-]{1,15}$/.test(s.parent)) fail("bBadValue", { name: "parent", detail: "interface name expected" });
      if (!s.subnet) fail("bBadValue", { name: "subnet", detail: "ipvlan needs a subnet" });
      const l3 = s.mode === "l3";
      const notes = l3
        ? [`L3: add a route on your router: ${s.subnet} via <docker-host-ip>.`, "L3 mode has no gateway option: do not set --gateway."]
        : ["L2: containers share the parent's MAC address; DHCP by MAC cannot tell them apart."];
      if (l3 && s.gateway) fail("bBadValue", { name: "gateway", detail: "not used in l3 mode" });
      return out(netOutput(shellOf(o), s, notes), "docker-ipvlan.sh");
    },
  }),

  "docker-internal-network-generator": mk({
    kh: "កម្មវិធីបង្កើតបណ្តាញខាងក្នុងរបស់ Docker",
    ov: [
      "Generates an internal network (no outbound access) and the Compose pattern of a two-network service that is reachable from a proxy but cannot call the internet.",
      "បង្កើតបណ្តាញខាងក្នុង (គ្មានការចេញក្រៅ) និងគំរូ Compose នៃសេវាពីរបណ្តាញ ដែលទៅដល់បានពី proxy តែមិនអាចហៅអ៊ីនធឺណិត។",
    ],
    use: [
      "Use it to isolate databases and workers: they talk to the app, not to the outside.",
      "ប្រើវាដើម្បីញែក database និង worker៖ ពួកវានិយាយជាមួយ app មិនមែនពិភពខាងក្រៅទេ។",
    ],
    lim: lim(
      "gen",
      "Internal networks block outbound traffic and also published ports from working on that network; a service that must be published or must call out needs a second, normal network.",
      "បណ្តាញខាងក្នុងរារាំងចរាចរណ៍ចេញ ហើយក៏រារាំងច្រកដែលបោះផ្សាយមិនឲ្យដំណើរការលើបណ្តាញនោះដែរ៖ សេវាដែលត្រូវបោះផ្សាយ ឬហៅចេញត្រូវការបណ្តាញធម្មតាទីពីរ។",
    ),
    input: false,
    opts: [
      NAME,
      SUBNET,
      ATTACH,
      tx("service", "db", "Backend service to place on the internal network.", "សេវា backend ដែលត្រូវដាក់លើបណ្តាញខាងក្នុង។"),
      tx("image", "postgres:16", "Backend image.", "រូបភាព backend។"),
      O.shell,
    ],
    s: [
      { name: "backend", service: "db", image: "postgres:16" },
      { name: "private", subnet: "10.88.0.0/24", service: "redis", image: "redis:7", attachable: true, shell: "powershell" },
    ],
    ...common2,
    run: (o) => {
      const shell = shellOf(o);
      const s = readNet(o, "bridge", { internal: true });
      const svc = dockerName("service", o.str("service", "db") ?? "");
      const img = plain("image", o.str("image", "postgres:16") ?? "");
      return out(
        join(
          netOutput(shell, s, [
            "Containers on this network cannot reach the internet or the host's LAN.",
            "Images must already be present or pulled before the container is placed only on an internal network.",
          ]),
          cmt("Compose pattern: 'app' sits on both networks, the database only on the internal one:"),
          `services:\n  app:\n    image: ${"nginx:1.27"}\n    networks: [frontend, ${yq(s.name)}]\n  ${yq(svc)}:\n    image: ${yq(img)}\n    networks: [${yq(s.name)}]\nnetworks:\n  frontend: {}\n  ${yq(s.name)}:\n    internal: true`,
        ),
        "docker-internal-network.sh",
      );
    },
  }),

  "docker-external-network-generator": mk({
    kh: "កម្មវិធីបង្កើតបណ្តាញខាងក្រៅរបស់ Docker",
    ov: [
      "Generates the Compose declaration of an external network (created outside the project) and the create-if-missing command.",
      "បង្កើតការប្រកាស Compose នៃបណ្តាញខាងក្រៅ (បង្កើតក្រៅគម្រោង) និងពាក្យបញ្ជាបង្កើតបើមិនទាន់មាន។",
    ],
    use: [
      "Use it to share one network, such as a reverse proxy network, between several Compose projects.",
      "ប្រើវាដើម្បីចែករំលែកបណ្តាញមួយ ដូចជាបណ្តាញ reverse proxy រវាងគម្រោង Compose ច្រើន។",
    ],
    lim: lim(
      "gen",
      "Compose does not create an external network and fails when it is missing; the 'name' key must match the real network name, including any project prefix.",
      "Compose មិនបង្កើតបណ្តាញខាងក្រៅទេ ហើយបរាជ័យពេលវាបាត់៖ key 'name' ត្រូវត្រូវនឹងឈ្មោះបណ្តាញពិតរួមទាំងបុព្វបទគម្រោង។",
    ),
    input: false,
    opts: [
      NAME,
      tx(
        "alias",
        "proxy",
        "Name used inside the compose file (the key under networks:).",
        "ឈ្មោះដែលប្រើក្នុងឯកសារ compose (key ក្រោម networks:)។",
      ),
      SUBNET,
      O.shell,
    ],
    s: [
      { name: "proxy-net", alias: "proxy" },
      { name: "shared", alias: "shared", subnet: "172.31.0.0/24", shell: "powershell" },
    ],
    ...common2,
    run: (o) => {
      const shell = shellOf(o);
      const s = readNet(o, "bridge");
      const alias = dockerName("alias", o.str("alias", "proxy") ?? "");
      return out(
        join(
          doc(shell, `External network ${s.name}`, "Linux, macOS, Windows"),
          cmt("Read-only: does it exist?"),
          line(shell, "docker", "network", "ls", "--filter", `name=^${s.name}$`),
          cmt("Create it once if it is missing (outside Compose):"),
          createCommand(shell, s),
          cmt("In each compose file that uses it:"),
          `networks:\n  ${yq(alias)}:\n    external: true\n    name: ${yq(s.name)}`,
          cmt("Then reference it from a service: 'networks: [" + alias + "]'."),
        ),
        "docker-external-network.sh",
      );
    },
  }),

  "docker-static-ip-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ IP ថេររបស់ Docker",
    ov: [
      "Reads 'service ip [image]' lines and writes a Compose file with fixed ipv4_address values and the matching subnet, plus the docker run --ip equivalents.",
      "អាន 'service ip [image]' រួចសរសេរឯកសារ Compose ដែលមាន ipv4_address ថេរ និង subnet ត្រូវគ្នា ព្រមទាំង docker run --ip ដែលស្មើគ្នា។",
    ],
    use: [
      "Use it when a service needs a predictable address, for example for firewall rules.",
      "ប្រើវាពេលសេវាត្រូវការអាសយដ្ឋានដែលទាយបាន ឧទាហរណ៍សម្រាប់ច្បាប់ firewall។",
    ],
    lim: lim(
      "gen",
      "Fixed addresses must lie inside the subnet and must not be the network or broadcast address; duplicates are rejected. Prefer DNS names unless an address really has to be fixed.",
      "អាសយដ្ឋានថេរត្រូវនៅក្នុង subnet ហើយមិនមែនអាសយដ្ឋាន network ឬ broadcast ទេ អាសយដ្ឋានស្ទួនត្រូវបានបដិសេធ។ ពេញចិត្តឈ្មោះ DNS លុះត្រាតែអាសយដ្ឋានត្រូវតែថេរ។",
    ),
    opts: [NAME, tx("subnet", "172.28.0.0/24", "Subnet of the network.", "Subnet នៃបណ្តាញ។"), O.shell],
    s: [
      { input: "web 172.28.0.10 nginx:1.27\ndb 172.28.0.20 postgres:16", name: "appnet", subnet: "172.28.0.0/24" },
      { input: "proxy 10.9.0.2\napi 10.9.0.3 myorg/api:2.1\nworker 10.9.0.4", name: "stack", subnet: "10.9.0.0/24", shell: "powershell" },
    ],
    ...common2,
    run: (o, text) => {
      const shell = shellOf(o);
      const s = readNet(o, "bridge");
      const sn = parseCidr(s.subnet);
      if (!sn || sn.v !== 4) fail("bBadValue", { name: "subnet", detail: "IPv4 CIDR expected" });
      const rows = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#"));
      if (rows.length === 0) fail("emptyInput", { name: "input" });
      if (rows.length > 500) fail("tooManyLines", { max: 500 });
      const seen = new Set<string>();
      const L: string[] = ["services:"];
      const runs: string[] = [];
      for (const r of rows) {
        const [svc, ip, img = "alpine:3.20"] = r.split(/\s+/);
        dockerName("service", svc ?? "");
        const a = parseAddr(ip ?? "");
        if (!a || a.v !== 4 || !containsAddr(sn, 4, a.n) || a.n === sn.network || a.n === sn.last)
          fail("bBadValue", { name: "ip", detail: `${(ip ?? "").slice(0, 40)} is not a host address in ${s.subnet}` });
        if (seen.has(ip)) fail("bBadValue", { name: "ip", detail: `${ip} is used twice` });
        seen.add(ip);
        L.push(`  ${yq(svc)}:`, `    image: ${yq(img)}`, "    networks:", `      ${yq(s.name)}:`, `        ipv4_address: ${ip}`);
        runs.push(
          block(
            shell,
            ["docker", "run", "-d"],
            [
              ["--name", svc],
              ["--network", s.name],
              ["--ip", ip],
            ],
            [img],
          ),
        );
      }
      return out(
        join(
          doc(shell, `Static IPs on ${s.name}`, "Linux, macOS, Windows"),
          cmt("Compose Specification (the subnet is declared once under networks):"),
          [...L, composeNetwork({ ...s, gateway: "" })].join("\n"),
          cmt("Plain docker run equivalents (create the network first with a --subnet):"),
          createCommand(shell, s),
          runs.join("\n"),
        ),
        "docker-static-ip.sh",
      );
    },
  }),

  "docker-dns-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ DNS របស់ Docker",
    ov: [
      "Writes the per-container DNS settings: dns servers, search domains, options, hostname and domain name, for docker run and Compose.",
      "សរសេរការកំណត់ DNS សម្រាប់ container នីមួយៗ៖ ម៉ាស៊ីនបម្រើ dns, search domain, ជម្រើស, hostname និងឈ្មោះដែន សម្រាប់ docker run និង Compose។",
    ],
    use: [
      "Use it when a container must use internal resolvers or search domains instead of the host's.",
      "ប្រើវាពេល container ត្រូវប្រើ resolver ខាងក្នុង ឬ search domain ជំនួសឲ្យរបស់ host។",
    ],
    lim: lim(
      "gen",
      "User-defined networks use Docker's embedded DNS (127.0.0.11) for container names and forward other queries to the servers set here; the default bridge copies the host resolv.conf.",
      "បណ្តាញកំណត់ដោយអ្នកប្រើប្រើ DNS ដែលបង្កប់របស់ Docker (127.0.0.11) សម្រាប់ឈ្មោះ container ហើយបញ្ជូនសំណួរផ្សេងទៀតទៅម៉ាស៊ីនបម្រើដែលកំណត់នៅទីនេះ។",
    ),
    input: false,
    opts: [
      tx("service", "app", "Service or container name.", "ឈ្មោះសេវា ឬ container។"),
      tx("image", "alpine:3.20", "Image.", "រូបភាព។"),
      tx("dns", "", "DNS servers, comma separated.", "ម៉ាស៊ីនបម្រើ DNS ផ្តាច់ដោយក្បៀស។"),
      tx("search", "", "Search domains, comma separated.", "search domain ផ្តាច់ដោយក្បៀស។"),
      tx("dnsOpt", "", "resolv.conf options such as ndots:2, comma separated.", "ជម្រើស resolv.conf ដូច ndots:2 ផ្តាច់ដោយក្បៀស។"),
      tx("hostname", "", "Container hostname.", "hostname របស់ container។"),
      tx("domainname", "", "Container domain name.", "ឈ្មោះដែនរបស់ container។"),
      O.shell,
    ],
    s: [
      { service: "app", dns: "1.1.1.1,9.9.9.9" },
      {
        service: "api",
        image: "myorg/api:2.1",
        dns: "10.0.0.2",
        search: "corp.example.com,svc.local",
        dnsOpt: "ndots:2,timeout:3",
        hostname: "api01",
        domainname: "corp.example.com",
        shell: "powershell",
      },
    ],
    rel: ["docker-dns-configuration-builder", "docker-network-alias-generator", "docker-extra-hosts-generator"],
    refs: NET_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const svc = dockerName("service", o.str("service", "app") ?? "");
      const img = plain("image", o.str("image", "alpine:3.20") ?? "");
      const dns = listOpt(o, "dns");
      for (const d of dns) if (!parseAddr(d)) fail("bBadValue", { name: "dns", detail: `${d.slice(0, 40)} is not an IP address` });
      const search = listOpt(o, "search");
      for (const d of search)
        if (!/^[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/.test(d))
          fail("bBadValue", { name: "search", detail: `${d.slice(0, 40)} is not a domain` });
      const opts = listOpt(o, "dnsOpt").map((x) => plain("dnsOpt", x));
      const hn = (o.str("hostname", "") ?? "").trim();
      const dn = (o.str("domainname", "") ?? "").trim();
      if (hn && !/^[A-Za-z0-9]([A-Za-z0-9-]{0,62})$/.test(hn))
        fail("bBadValue", { name: "hostname", detail: "letters, digits, hyphen, max 63" });
      const Y: string[] = ["services:", `  ${yq(svc)}:`, `    image: ${yq(img)}`];
      if (dns.length) Y.push("    dns:", ...dns.map((d) => `      - ${yq(d)}`));
      if (search.length) Y.push("    dns_search:", ...search.map((d) => `      - ${yq(d)}`));
      if (opts.length) Y.push("    dns_opt:", ...opts.map((d) => `      - ${yq(d)}`));
      if (hn) Y.push(`    hostname: ${yq(hn)}`);
      if (dn) Y.push(`    domainname: ${yq(dn)}`);
      return out(
        join(
          doc(shell, `DNS settings for ${svc}`, "Linux, macOS, Windows"),
          block(
            shell,
            ["docker", "run", "-d"],
            [
              ["--name", svc],
              ...dns.map((d) => ["--dns", d]),
              ...search.map((d) => ["--dns-search", d]),
              ...opts.map((d) => ["--dns-option", d]),
              hn && ["--hostname", hn],
              dn && ["--domainname", dn],
            ],
            [img],
          ),
          cmt("Compose Specification equivalent:"),
          Y.join("\n"),
          cmt("Verify inside the container:"),
          line(shell, "docker", "exec", svc, "cat", "/etc/resolv.conf"),
        ),
        "docker-dns.sh",
      );
    },
  }),

  "docker-network-alias-generator": mk({
    kh: "កម្មវិធីបង្កើត alias បណ្តាញរបស់ Docker",
    ov: [
      "Writes --network-alias flags and the Compose aliases block per network.",
      "សរសេរទង់ --network-alias និងប្លុក aliases របស់ Compose សម្រាប់បណ្តាញនីមួយៗ។",
    ],
    use: [
      "Use it to give a service extra DNS names on a network, for example for blue-green switching or legacy host names.",
      "ប្រើវាដើម្បីផ្តល់ឈ្មោះ DNS បន្ថែមដល់សេវាលើបណ្តាញ ឧទាហរណ៍សម្រាប់ blue-green ឬឈ្មោះ host ចាស់។",
    ],
    lim: lim(
      "gen",
      "An alias is only visible to other containers on the same user-defined network; the default bridge does not resolve names. The same alias on two containers returns both addresses in DNS round-robin.",
      "alias មើលឃើញបានតែដោយ container ផ្សេងលើបណ្តាញកំណត់ដោយអ្នកប្រើដូចគ្នាប៉ុណ្ណោះ។ alias ដូចគ្នាលើ container ពីរបញ្ជូនអាសយដ្ឋានទាំងពីរតាម DNS round-robin។",
    ),
    input: false,
    opts: [
      tx("service", "api", "Service name.", "ឈ្មោះសេវា។"),
      tx("image", "myorg/api:2.1", "Image.", "រូបភាព។"),
      tx("network", "appnet", "Network.", "បណ្តាញ។"),
      tx("aliases", "api,backend", "Aliases, comma separated.", "alias ផ្តាច់ដោយក្បៀស។"),
      O.shell,
    ],
    s: [
      { service: "api", network: "appnet", aliases: "api,backend" },
      { service: "db", image: "postgres:16", network: "data", aliases: "postgres.internal,primary", shell: "powershell" },
    ],
    rel: ["docker-dns-configuration-generator", "docker-network-connect-command-generator", "docker-extra-hosts-generator"],
    refs: NET_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const svc = dockerName("service", o.str("service", "api") ?? "");
      const img = plain("image", o.str("image", "myorg/api:2.1") ?? "");
      const net = dockerName("network", o.str("network", "appnet") ?? "");
      const al = listOpt(o, "aliases").map((a) => dockerName("aliases", a));
      if (al.length === 0) fail("emptyInput", { name: "aliases" });
      return out(
        join(
          doc(shell, `Network aliases for ${svc}`, "Linux, macOS, Windows"),
          block(shell, ["docker", "run", "-d"], [["--name", svc], ["--network", net], ...al.map((a) => ["--network-alias", a])], [img]),
          cmt("Compose Specification equivalent:"),
          `services:\n  ${yq(svc)}:\n    image: ${yq(img)}\n    networks:\n      ${yq(net)}:\n        aliases:\n${al.map((a) => `          - ${yq(a)}`).join("\n")}\nnetworks:\n  ${yq(net)}: {}`,
          cmt("Verify from another container on the same network:"),
          line(shell, "docker", "run", "--rm", "--network", net, "busybox:1.36", "nslookup", al[0]),
        ),
        "docker-alias.sh",
      );
    },
  }),

  "docker-extra-hosts-generator": mk({
    kh: "កម្មវិធីបង្កើត extra hosts របស់ Docker",
    ov: [
      "Turns 'hostname ip' lines into --add-host flags, Compose extra_hosts and /etc/hosts lines, including host-gateway.",
      "ប្តូរបន្ទាត់ 'hostname ip' ទៅជាទង់ --add-host, extra_hosts របស់ Compose និងបន្ទាត់ /etc/hosts រួមទាំង host-gateway។",
    ],
    use: [
      "Use it to reach the host (host.docker.internal on Linux) or pin a name to an address inside one container.",
      "ប្រើវាដើម្បីទៅដល់ host (host.docker.internal លើ Linux) ឬចងឈ្មោះទៅអាសយដ្ឋានក្នុង container មួយ។",
    ],
    lim: lim(
      "gen",
      "host-gateway needs Docker Engine 20.10 or newer; host.docker.internal resolves by itself on Docker Desktop. Entries only affect the one container.",
      "host-gateway ត្រូវការ Docker Engine 20.10 ឬថ្មីជាង៖ host.docker.internal ដោះស្រាយដោយខ្លួនឯងលើ Docker Desktop។ ធាតុប៉ះពាល់តែ container មួយប៉ុណ្ណោះ។",
    ),
    opts: [tx("service", "app", "Service name.", "ឈ្មោះសេវា។"), tx("image", "alpine:3.20", "Image.", "រូបភាព។"), O.shell],
    s: [
      { input: "host.docker.internal host-gateway\ndb.local 10.0.0.5" },
      {
        input: "api.test 192.168.1.20\nv6.test fd00::5\nmetrics.local 10.0.0.9",
        service: "worker",
        image: "myorg/worker:3",
        shell: "powershell",
      },
    ],
    rel: ["docker-dns-configuration-generator", "docker-network-alias-generator", "docker-host-network-configuration-generator"],
    refs: NET_REFS,
    run: (o, text) => {
      const shell = shellOf(o);
      const svc = dockerName("service", o.str("service", "app") ?? "");
      const img = plain("image", o.str("image", "alpine:3.20") ?? "");
      const rows = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#"));
      if (rows.length === 0) fail("emptyInput", { name: "input" });
      if (rows.length > 1000) fail("tooManyLines", { max: 1000 });
      const pairs: [string, string][] = rows.map((r) => {
        const [h, ip] = r.split(/\s+/);
        if (!h || !ip || !/^[A-Za-z0-9]([A-Za-z0-9._-]{0,251}[A-Za-z0-9])?$/.test(h))
          fail("bBadValue", { name: "hostname", detail: (h ?? r).slice(0, 40) });
        if (ip !== "host-gateway" && !parseAddr(ip)) fail("bBadValue", { name: "ip", detail: ip.slice(0, 40) });
        return [h, ip];
      });
      return out(
        join(
          doc(shell, `extra hosts for ${svc}`, "Linux, macOS, Windows"),
          block(shell, ["docker", "run", "-d"], [["--name", svc], ...pairs.map(([h, ip]) => ["--add-host", `${h}:${ip}`])], [img]),
          cmt("Compose Specification equivalent (IPv6 addresses must be quoted):"),
          `services:\n  ${yq(svc)}:\n    image: ${yq(img)}\n    extra_hosts:\n${pairs.map(([h, ip]) => `      - ${JSON.stringify(`${h}:${ip}`)}`).join("\n")}`,
          cmt(
            "Result in /etc/hosts of the container:",
            ...pairs.map(([h, ip]) => (ip === "host-gateway" ? `<host gateway IP>  ${h}` : `${ip}  ${h}`)),
          ),
        ),
        "docker-extra-hosts.sh",
      );
    },
  }),

  "docker-port-mapping-generator": mk({
    kh: "កម្មវិធីបង្កើតការផ្គូផ្គងច្រករបស់ Docker",
    ov: [
      "Builds -p flags and Compose ports from a simple list, with a bind address and protocol, in short and long syntax.",
      "បង្កើតទង់ -p និង ports របស់ Compose ពីបញ្ជីសាមញ្ញ ជាមួយអាសយដ្ឋាន bind និង protocol ក្នុងវាក្យសម្ព័ន្ធខ្លី និងវែង។",
    ],
    use: [
      "Use it to publish ports safely: bind to 127.0.0.1 by default instead of every interface.",
      "ប្រើវាដើម្បីបោះផ្សាយច្រកដោយសុវត្ថិភាព៖ bind ទៅ 127.0.0.1 តាមលំនាំដើមជំនួសឲ្យគ្រប់ចំណុចប្រទាក់។",
    ],
    lim: lim(
      "gen",
      "Bare '8080:80' publishes on every interface and Docker adds firewall rules that bypass ufw; the default here is 127.0.0.1. Ranges must have equal lengths.",
      "'8080:80' ទទេបោះផ្សាយលើគ្រប់ចំណុចប្រទាក់ ហើយ Docker បន្ថែមច្បាប់ firewall ដែលរំលង ufw៖ លំនាំដើមនៅទីនេះគឺ 127.0.0.1។ ជួរត្រូវមានប្រវែងស្មើគ្នា។",
    ),
    opts: [
      tx("service", "web", "Service name.", "ឈ្មោះសេវា។"),
      tx("image", "nginx:1.27", "Image.", "រូបភាព។"),
      tx(
        "bind",
        "127.0.0.1",
        "Default host IP for mappings that have none. Use 0.0.0.0 to publish to every interface.",
        "IP host លំនាំដើមសម្រាប់ការផ្គូផ្គងដែលគ្មាន។ ប្រើ 0.0.0.0 ដើម្បីបោះផ្សាយទៅគ្រប់ចំណុចប្រទាក់។",
      ),
      O.shell,
    ],
    s: [
      { input: "8080:80\n8443:443" },
      {
        input: "127.0.0.1:5432:5432/tcp\n9000-9002:9000-9002\n5353:5353/udp\n[::1]:3000:3000",
        service: "db",
        image: "postgres:16",
        bind: "0.0.0.0",
        shell: "powershell",
      },
    ],
    rel: ["docker-port-mapping-validator", "docker-port-conflict-detector", "docker-port-exposure-analyzer"],
    refs: NET_REFS,
    run: (o, text) => {
      const shell = shellOf(o);
      const svc = dockerName("service", o.str("service", "web") ?? "");
      const img = plain("image", o.str("image", "nginx:1.27") ?? "");
      const bind = (o.str("bind", "127.0.0.1") ?? "").trim();
      if (bind && !parseAddr(bind)) fail("bBadValue", { name: "bind", detail: bind.slice(0, 40) });
      const rows = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#"));
      if (rows.length === 0) fail("emptyInput", { name: "input" });
      if (rows.length > 2000) fail("tooManyLines", { max: 2000 });
      const flags: string[][] = [];
      const short: string[] = [];
      const long: string[] = [];
      rows.forEach((r, i) => {
        const p = parsePort(r);
        if (typeof p === "string") fail("bBadValue", { name: `line ${i + 1}`, detail: p });
        const ip = p.hostIp || bind;
        const host = p.hostStart === null ? "" : p.hostEnd !== p.hostStart ? `${p.hostStart}-${p.hostEnd}` : String(p.hostStart);
        const ctr = p.ctrEnd !== p.ctrStart ? `${p.ctrStart}-${p.ctrEnd}` : String(p.ctrStart);
        const ipText = ip.includes(":") ? `[${ip}]` : ip;
        const spec = `${ip ? `${ipText}:` : ""}${host}${host || ip ? ":" : ""}${ctr}${p.proto === "tcp" ? "" : `/${p.proto}`}`.replace(
          /^:/,
          "",
        );
        flags.push(["-p", spec]);
        short.push(`      - ${JSON.stringify(spec)}`);
        if (p.hostStart === p.hostEnd && p.ctrStart === p.ctrEnd)
          long.push(
            `      - target: ${p.ctrStart}\n        published: ${JSON.stringify(host)}\n        protocol: ${p.proto}${ip ? `\n        host_ip: ${yq(ip)}` : ""}`,
          );
        else long.push(`      # range ${spec}: use the short syntax above (long syntax maps one port per entry)`);
      });
      return out(
        join(
          doc(shell, `Published ports for ${svc}`, "Linux, macOS, Windows"),
          block(shell, ["docker", "run", "-d"], [["--name", svc], ...flags], [img]),
          cmt("Compose Specification, short syntax:"),
          `services:\n  ${yq(svc)}:\n    image: ${yq(img)}\n    ports:\n${short.join("\n")}`,
          cmt("Compose Specification, long syntax:"),
          `services:\n  ${yq(svc)}:\n    image: ${yq(img)}\n    ports:\n${long.join("\n")}`,
          cmt("Verify: docker port " + svc),
        ),
        "docker-ports.sh",
      );
    },
  }),

  ...networkMoreTools,
};
