/* Docker Tools: networking calculators, validators and analyzers (agent B). Pasted-text analysis only; nothing contacts a daemon. */
import {
  O,
  arr,
  block,
  clip,
  cmt,
  dockerName,
  fail,
  head,
  isObj,
  join,
  line,
  lim,
  mk,
  nu,
  obj,
  out,
  parseJson,
  plain,
  readLines,
  se,
  shellOf,
  str,
  tx,
  type DockerTool,
} from "../core/b-kit";
import {
  DOCKER_DEFAULT_POOLS,
  analyzePorts,
  containsAddr,
  extractPortSpecs,
  fmtAddr,
  fmtCidr,
  hasHostBits,
  hostPorts,
  netmask,
  overlaps,
  parseAddr,
  parseCidr,
  parsePort,
  prefixOfMask,
  rangeToCidrs,
  size,
  splitCidr,
  wildcard,
  type Cidr,
} from "../core/b-net";

const NET_REFS = ["networking", "cli-reference"];

function cidrRow(c: Cidr): Record<string, unknown> {
  const hosts = c.v === 4 ? (c.prefix >= 31 ? size(c) : size(c) - 2n) : size(c);
  return {
    cidr: fmtCidr(c),
    version: c.v,
    network: fmtAddr(c.v, c.network),
    ...(c.v === 4 ? { netmask: netmask(c.prefix), wildcard: wildcard(c.prefix), broadcast: c.prefix >= 31 ? "" : fmtAddr(4, c.last) } : {}),
    firstAddress: fmtAddr(c.v, c.v === 4 && c.prefix < 31 ? c.network + 1n : c.network),
    lastAddress: fmtAddr(c.v, c.v === 4 && c.prefix < 31 ? c.last - 1n : c.last),
    usableAddresses: hosts.toString(),
    hostBitsSet: hasHostBits(c),
  };
}
function needCidr(s: string, name = "input"): Cidr {
  const c = parseCidr(s);
  if (!c) fail("bBadValue", { name, detail: clip(s, 50) });
  return c;
}
const asLines = (t: string) => readLines(t, { keepComments: false }).slice(0, 5000);

interface Insp {
  name: string;
  driver: string;
  scope: string;
  internal: boolean;
  subnets: string[];
  gateways: string[];
  containers: { name: string; ipv4: string; ipv6: string; mac: string }[];
}
function readInspect(text: string): Insp[] {
  const j = parseJson(text);
  const list = Array.isArray(j) ? j : [j];
  const res: Insp[] = [];
  for (const n of list) {
    if (!isObj(n)) continue;
    const cfg = arr(obj(n.IPAM).Config).map(obj);
    const ctrs = Object.entries(obj(n.Containers)).map(([id, c]) => {
      const cc = obj(c);
      return { name: str(cc.Name, id.slice(0, 12)), ipv4: str(cc.IPv4Address), ipv6: str(cc.IPv6Address), mac: str(cc.MacAddress) };
    });
    res.push({
      name: str(n.Name),
      driver: str(n.Driver),
      scope: str(n.Scope),
      internal: n.Internal === true,
      subnets: cfg.map((c) => str(c.Subnet)).filter(Boolean),
      gateways: cfg.map((c) => str(c.Gateway)).filter(Boolean),
      containers: ctrs,
    });
  }
  if (res.length === 0) fail("bNoData", { what: "network" });
  return res;
}

export const networkMoreTools: Record<string, DockerTool> = {
  "docker-network-inspect-json-viewer": mk({
    kh: "កម្មវិធីមើល JSON នៃ docker network inspect",
    ov: [
      "Reads the JSON of docker network inspect and shows driver, scope, subnets, gateways, options and every attached container with its addresses.",
      "អាន JSON នៃ docker network inspect ហើយបង្ហាញ driver, scope, subnet, gateway, ជម្រើស និង container ដែលភ្ជាប់ទាំងអស់ជាមួយអាសយដ្ឋាន។",
    ],
    use: [
      "Paste the output of 'docker network inspect NAME' to read it without scrolling through raw JSON.",
      "បិទភ្ជាប់លទ្ធផលនៃ 'docker network inspect NAME' ដើម្បីអានដោយមិនរមូរ JSON ដើម។",
    ],
    lim: lim("ana", "Only fields present in the pasted JSON are shown.", "បង្ហាញតែវាលដែលមាននៅក្នុង JSON ដែលបានបិទភ្ជាប់ប៉ុណ្ណោះ។"),
    s: [
      {
        input:
          '[{"Name":"appnet","Driver":"bridge","Scope":"local","Internal":false,"IPAM":{"Config":[{"Subnet":"172.28.0.0/16","Gateway":"172.28.0.1"}]},"Containers":{"abc123def456":{"Name":"web","IPv4Address":"172.28.0.2/16","IPv6Address":"","MacAddress":"02:42:ac:1c:00:02"}},"Options":{}}]',
      },
      {
        input:
          '{"Name":"lan","Driver":"macvlan","Scope":"local","Internal":true,"IPAM":{"Config":[{"Subnet":"192.168.1.0/24","Gateway":"192.168.1.1"}]},"Containers":{}}',
      },
    ],
    rel: ["docker-network-topology-visualizer", "docker-network-configuration-validator", "docker-network-troubleshooting-tool"],
    refs: NET_REFS,
    run: (_o, text) => {
      const nets = readInspect(text);
      return { networks: nets.length, results: nets.map((n) => ({ ...n, containerCount: n.containers.length })) };
    },
  }),

  "docker-network-configuration-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ការកំណត់បណ្តាញ Docker",
    ov: [
      "Checks a network definition: name, driver, subnet, gateway, IP range and overlap with Docker's default address pools.",
      "ពិនិត្យនិយមន័យបណ្តាញ៖ ឈ្មោះ driver subnet gateway ជួរ IP និងការជាន់ជាមួយ pool អាសយដ្ឋានលំនាំដើមរបស់ Docker។",
    ],
    use: [
      "Use it before 'docker network create' to catch a gateway outside the subnet or a subnet with host bits.",
      "ប្រើវាមុន 'docker network create' ដើម្បីចាប់ gateway ក្រៅ subnet ឬ subnet ដែលមាន host bits។",
    ],
    lim: lim("ana", "Overlap with your own LAN or VPN cannot be known here.", "ការជាន់ជាមួយ LAN ឬ VPN របស់អ្នកមិនអាចដឹងនៅទីនេះបានទេ។"),
    input: false,
    opts: [
      tx("name", "appnet", "Network name.", "ឈ្មោះបណ្តាញ។"),
      se("driver", ["bridge", "overlay", "macvlan", "ipvlan", "host", "none"], "bridge", "Driver.", "Driver។"),
      tx("subnet", "172.28.0.0/16", "Subnet (CIDR).", "Subnet (CIDR)។"),
      tx("gateway", "172.28.0.1", "Gateway.", "Gateway។"),
      tx("ipRange", "", "IP range (CIDR).", "ជួរ IP (CIDR)។"),
    ],
    s: [
      { name: "appnet", driver: "bridge", subnet: "172.28.0.0/16", gateway: "172.28.0.1" },
      { name: "bad net", driver: "macvlan", subnet: "10.0.0.5/24", gateway: "10.1.0.1", ipRange: "10.2.0.0/25" },
    ],
    rel: ["docker-network-ip-conflict-detector", "docker-network-subnet-calculator", "docker-network-configuration-generator"],
    refs: NET_REFS,
    run: (o) => {
      const issues: string[] = [];
      const name = (o.str("name", "") ?? "").trim();
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(name)) issues.push(`error badName: ${clip(name, 40)}`);
      const driver = o.str("driver", "bridge") ?? "bridge";
      const subnet = (o.str("subnet", "") ?? "").trim();
      const gw = (o.str("gateway", "") ?? "").trim();
      const rng = (o.str("ipRange", "") ?? "").trim();
      const sn = subnet ? parseCidr(subnet) : null;
      if (subnet && !sn) issues.push(`error badSubnet: ${clip(subnet, 40)}`);
      if (sn) {
        if (hasHostBits(sn)) issues.push(`error hostBitsSet: use ${fmtCidr(sn)}`);
        if (sn.v === 4 && sn.prefix > 29) issues.push("warning tinySubnet: fewer than 6 usable addresses");
        if (sn.v === 4 && sn.prefix < 16) issues.push("warning hugeSubnet: larger than /16 wastes address space");
        for (const p of DOCKER_DEFAULT_POOLS) {
          const pc = parseCidr(p);
          if (pc && overlaps(pc, sn) && driver === "bridge")
            issues.push(`info inDefaultPool: overlaps Docker default pool ${p}; fine if nothing else uses it`);
        }
      }
      if (gw) {
        const g = parseAddr(gw);
        if (!g) issues.push(`error badGateway: ${clip(gw, 40)}`);
        else if (!sn) issues.push("error gatewayWithoutSubnet");
        else if (!containsAddr(sn, g.v, g.n)) issues.push("error gatewayOutsideSubnet");
        else if (g.n === sn.network || g.n === sn.last) issues.push("error gatewayIsNetworkOrBroadcast");
      }
      if (rng) {
        const r = parseCidr(rng);
        if (!r) issues.push(`error badIpRange: ${clip(rng, 40)}`);
        else if (!sn || r.network < sn.network || r.last > sn.last) issues.push("error ipRangeOutsideSubnet");
      }
      if (driver === "macvlan" && !sn) issues.push("error macvlanNeedsSubnet");
      if ((driver === "host" || driver === "none") && (subnet || gw || rng)) issues.push(`error ${driver}TakesNoIpam`);
      if (driver === "ipvlan" && gw) issues.push("info ipvlanL3NoGateway: l3 mode has no gateway");
      return { valid: !issues.some((i) => i.startsWith("error")), issues: issues.length ? issues : ["ok"] };
    },
  }),

  "docker-network-topology-visualizer": mk({
    kh: "កម្មវិធីបង្ហាញរចនាសម្ព័ន្ធបណ្តាញ Docker",
    ov: [
      "Turns one or more docker network inspect results into a Mermaid graph and an indented text tree of networks and containers.",
      "ប្តូរលទ្ធផល docker network inspect មួយ ឬច្រើនទៅជាក្រាហ្វ Mermaid និងដើមឈើអត្ថបទនៃបណ្តាញ និង container។",
    ],
    use: [
      "Paste a JSON array from 'docker network inspect $(docker network ls -q)' to see which container is on which network.",
      "បិទភ្ជាប់អារេ JSON ពី 'docker network inspect $(docker network ls -q)' ដើម្បីមើលថា container ណានៅលើបណ្តាញណា។",
    ],
    lim: lim(
      "ana",
      "The drawing shows only what the pasted JSON lists; stopped containers do not appear.",
      "រូបភាពបង្ហាញតែអ្វីដែល JSON រាយ container ដែលឈប់មិនបង្ហាញទេ។",
    ),
    s: [
      {
        input:
          '[{"Name":"front","Driver":"bridge","IPAM":{"Config":[{"Subnet":"172.20.0.0/24"}]},"Containers":{"a":{"Name":"proxy","IPv4Address":"172.20.0.2/24"},"b":{"Name":"app","IPv4Address":"172.20.0.3/24"}}},{"Name":"back","Driver":"bridge","Internal":true,"IPAM":{"Config":[{"Subnet":"172.21.0.0/24"}]},"Containers":{"b":{"Name":"app","IPv4Address":"172.21.0.2/24"},"c":{"Name":"db","IPv4Address":"172.21.0.3/24"}}}]',
      },
      { input: '{"Name":"solo","Driver":"overlay","Containers":{}}' },
    ],
    rel: ["docker-network-inspect-json-viewer", "docker-compose-dependency-visualizer", "docker-network-troubleshooting-tool"],
    refs: NET_REFS,
    run: (_o, text) => {
      const nets = readInspect(text).slice(0, 200);
      const id = (s: string) => s.replace(/[^A-Za-z0-9_]/g, "_");
      const m = ["graph LR"];
      const tree: string[] = [];
      for (const n of nets) {
        m.push(`  N_${id(n.name)}[["${n.name} (${n.driver}${n.internal ? ", internal" : ""})"]]`);
        tree.push(`${n.name} [${n.driver}${n.internal ? ", internal" : ""}] ${n.subnets.join(", ")}`);
        for (const c of n.containers.slice(0, 500)) {
          m.push(`  C_${id(c.name)}("${c.name}") ---|${c.ipv4 || "?"}| N_${id(n.name)}`);
          tree.push(`  +- ${c.name} ${c.ipv4}`);
        }
      }
      return out(`${m.join("\n")}\n\n${tree.join("\n")}`, "network-topology.mmd");
    },
  }),

  "docker-network-subnet-calculator": mk({
    kh: "កម្មវិធីគណនា subnet បណ្តាញ Docker",
    ov: [
      "Calculates network, mask, wildcard, broadcast, first and last usable address and host count for each CIDR line, IPv4 and IPv6.",
      "គណនា network, mask, wildcard, broadcast, អាសយដ្ឋានប្រើបានដំបូង និងចុងក្រោយ និងចំនួន host សម្រាប់ CIDR នីមួយៗ IPv4 និង IPv6។",
    ],
    use: ["Use it to size a Docker network before you create it.", "ប្រើវាដើម្បីកំណត់ទំហំបណ្តាញ Docker មុនបង្កើត។"],
    lim: lim("ana", "Pure arithmetic; it does not know which addresses are already in use.", "គណិតវិទ្យាសុទ្ធ វាមិនដឹងថាអាសយដ្ឋានណាកំពុងប្រើទេ។"),
    s: [{ input: "172.28.0.0/16\n192.168.1.0/24" }, { input: "10.0.0.0/30\nfd00:dead:beef::/64\n10.1.2.3/31" }],
    rel: ["docker-network-cidr-calculator", "docker-network-ip-range-calculator", "docker-network-gateway-calculator"],
    refs: NET_REFS,
    run: (_o, text) => ({ results: asLines(text).map((l) => cidrRow(needCidr(l))) }),
  }),

  "docker-network-cidr-calculator": mk({
    kh: "កម្មវិធីគណនា CIDR បណ្តាញ Docker",
    ov: [
      "Converts between a prefix length and a dotted netmask, and splits a CIDR into smaller subnets.",
      "ប្តូររវាងប្រវែង prefix និង netmask ជាចំណុច និងបំបែក CIDR ទៅជា subnet តូចជាង។",
    ],
    use: [
      "Use it to carve one pool such as 10.20.0.0/16 into /24 networks for several Compose projects.",
      "ប្រើវាដើម្បីបំបែក pool មួយដូច 10.20.0.0/16 ទៅជាបណ្តាញ /24 សម្រាប់គម្រោង Compose ច្រើន។",
    ],
    lim: lim("ana", "At most 1,024 subnets are listed; the total count is always shown.", "រាយអតិបរមា ១,០២៤ subnet ចំនួនសរុបតែងតែបង្ហាញ។"),
    opts: [
      nu(
        "splitPrefix",
        0,
        0,
        128,
        "Split into subnets of this prefix length (0 = no split).",
        "បំបែកទៅជា subnet នៃប្រវែង prefix នេះ (0 = មិនបំបែក)។",
      ),
    ],
    s: [{ input: "10.20.0.0/16", splitPrefix: 24 }, { input: "255.255.255.0" }],
    rel: ["docker-network-subnet-calculator", "docker-network-ip-range-calculator", "docker-network-ip-conflict-detector"],
    refs: NET_REFS,
    run: (o, text) => {
      const t = readLines(text)[0];
      const mp = prefixOfMask(t);
      if (mp !== null && !t.includes("/"))
        return { netmask: t, prefix: mp, cidrSuffix: `/${mp}`, wildcard: wildcard(mp), addresses: (2 ** (32 - mp)).toString() };
      const c = needCidr(t);
      const sp = o.int("splitPrefix", 0, 0, 128);
      const base = { ...cidrRow(c), prefix: c.prefix };
      if (!sp) return base;
      if (sp <= c.prefix || sp > c.bits)
        fail("bBadValue", { name: "splitPrefix", detail: `must be between ${c.prefix + 1} and ${c.bits}` });
      const r = splitCidr(c, sp);
      return { ...base, subnetCount: r.total.toString(), subnets: r.subnets.map(fmtCidr), truncated: r.total > BigInt(r.subnets.length) };
    },
  }),

  "docker-network-ip-range-calculator": mk({
    kh: "កម្មវិធីគណនាជួរ IP បណ្តាញ Docker",
    ov: [
      "Converts 'start-end' IP ranges into the smallest list of CIDR blocks (for --ip-range) and CIDRs into their range.",
      "ប្តូរជួរ IP 'start-end' ទៅជាបញ្ជី CIDR តូចបំផុត (សម្រាប់ --ip-range) និង CIDR ទៅជួររបស់វា។",
    ],
    use: [
      "Use it when your DHCP or IPAM plan gives a range but Docker wants CIDR notation.",
      "ប្រើវាពេលផែនការ DHCP ឬ IPAM ផ្តល់ជួរ ប៉ុន្តែ Docker ចង់បាននិយមន័យ CIDR។",
    ],
    lim: lim(
      "ana",
      "A range that is not aligned produces several CIDR blocks; Docker accepts only one --ip-range, so choose an aligned block.",
      "ជួរដែលមិនតម្រឹមបង្កើតប្លុក CIDR ច្រើន Docker ទទួលតែ --ip-range មួយ ដូច្នេះសូមជ្រើសប្លុកតម្រឹម។",
    ),
    s: [{ input: "192.168.1.192 - 192.168.1.223\n10.0.0.1-10.0.0.10" }, { input: "172.20.0.0/28" }],
    rel: ["docker-network-subnet-calculator", "docker-network-cidr-calculator", "docker-macvlan-network-generator"],
    refs: NET_REFS,
    run: (_o, text) => ({
      results: asLines(text).map((l) => {
        const m = /^(\S+)\s*-\s*(\S+)$/.exec(l);
        if (m) {
          const a = parseAddr(m[1]);
          const b = parseAddr(m[2]);
          if (!a || !b || a.v !== b.v || a.n > b.n) fail("bBadValue", { name: "range", detail: clip(l, 50) });
          const blocks = rangeToCidrs(a.v, a.n, b.n).map(fmtCidr);
          return { input: l, count: (b.n - a.n + 1n).toString(), cidrBlocks: blocks, singleBlock: blocks.length === 1 };
        }
        const c = needCidr(l);
        return { input: l, first: fmtAddr(c.v, c.network), last: fmtAddr(c.v, c.last), count: size(c).toString() };
      }),
    }),
  }),

  "docker-network-gateway-calculator": mk({
    kh: "កម្មវិធីគណនា gateway បណ្តាញ Docker",
    ov: [
      "Shows the gateway Docker would use for a subnet (the first host address) and checks a gateway you propose.",
      "បង្ហាញ gateway ដែល Docker នឹងប្រើសម្រាប់ subnet (អាសយដ្ឋាន host ដំបូង) និងពិនិត្យ gateway ដែលអ្នកស្នើ។",
    ],
    use: [
      "Use it to pick a gateway that is valid and does not collide with the first container address.",
      "ប្រើវាដើម្បីជ្រើស gateway ត្រឹមត្រូវ ដែលមិនប៉ះពាល់អាសយដ្ឋាន container ដំបូង។",
    ],
    lim: lim(
      "ana",
      "The default gateway rule describes Docker's bridge IPAM; a macvlan gateway must be your real router.",
      "ច្បាប់ gateway លំនាំដើមពិពណ៌នា IPAM bridge របស់ Docker៖ gateway របស់ macvlan ត្រូវតែជា router ពិតរបស់អ្នក។",
    ),
    opts: [tx("gateway", "", "Gateway to check (optional).", "Gateway ដែលត្រូវពិនិត្យ (ជាជម្រើស)។")],
    s: [{ input: "172.28.0.0/16" }, { input: "192.168.1.0/24", gateway: "192.168.1.254" }],
    rel: ["docker-network-subnet-calculator", "docker-static-ip-configuration-generator", "docker-network-configuration-validator"],
    refs: NET_REFS,
    run: (o, text) => {
      const c = needCidr(readLines(text)[0]);
      if (c.v !== 4) fail("bBadValue", { name: "input", detail: "IPv4 expected" });
      const dflt = fmtAddr(4, c.network + 1n);
      const gw = (o.str("gateway", "") ?? "").trim();
      const res: Record<string, unknown> = { subnet: fmtCidr(c), defaultGateway: dflt, firstContainerAddress: fmtAddr(4, c.network + 2n) };
      if (gw) {
        const g = parseAddr(gw);
        const ok = !!g && g.v === 4 && containsAddr(c, 4, g.n) && g.n !== c.network && g.n !== c.last;
        res.proposedGateway = gw;
        res.proposedValid = ok;
        res.note = ok
          ? gw === dflt
            ? "matches Docker's default"
            : "valid; keep the default address free for nothing else"
          : "not a host address inside the subnet";
      }
      return res;
    },
  }),

  "docker-network-ip-conflict-detector": mk({
    kh: "កម្មវិធីរកការជាន់ IP របស់បណ្តាញ Docker",
    ov: [
      "Finds overlapping subnets and duplicate addresses in a list of 'name cidr' lines and flags overlaps with Docker's default pools.",
      "រក subnet ដែលជាន់គ្នា និងអាសយដ្ឋានស្ទួនក្នុងបញ្ជី 'name cidr' ហើយសម្គាល់ការជាន់ជាមួយ pool លំនាំដើមរបស់ Docker។",
    ],
    use: [
      "Paste your VPN, LAN and Docker networks to see which ones cannot coexist.",
      "បិទភ្ជាប់ VPN, LAN និងបណ្តាញ Docker របស់អ្នក ដើម្បីមើលថាមួយណាមិនអាចរួមគ្នាបាន។",
    ],
    lim: lim(
      "ana",
      "Only the lines you paste are compared; routes learned elsewhere are unknown.",
      "ប្រៀបធៀបតែបន្ទាត់ដែលអ្នកបិទភ្ជាប់ ផ្លូវដែលរៀនពីកន្លែងផ្សេងមិនស្គាល់ទេ។",
    ),
    s: [
      { input: "lan 192.168.1.0/24\nvpn 192.168.1.128/25\nappnet 172.28.0.0/16\nbackend 172.28.5.0/24" },
      { input: "a 10.0.0.0/8\nb 10.1.2.3\nc 10.1.2.3\nd fd00::/8\ne fd00:1::/32" },
    ],
    rel: ["docker-network-subnet-calculator", "docker-network-configuration-validator", "docker-static-ip-configuration-generator"],
    refs: NET_REFS,
    run: (_o, text) => {
      const items = asLines(text).map((l, i) => {
        const p = l.split(/\s+/);
        const cidr = p.length > 1 ? p[1] : p[0];
        return { name: p.length > 1 ? p[0] : `line${i + 1}`, c: needCidr(cidr) };
      });
      const conflicts: Record<string, string>[] = [];
      for (let i = 0; i < items.length && conflicts.length < 1000; i += 1)
        for (let j = i + 1; j < items.length && conflicts.length < 1000; j += 1)
          if (overlaps(items[i].c, items[j].c)) {
            const same = items[i].c.network === items[j].c.network && items[i].c.last === items[j].c.last;
            conflicts.push({
              a: `${items[i].name} ${fmtCidr(items[i].c)}`,
              b: `${items[j].name} ${fmtCidr(items[j].c)}`,
              kind: same ? "identical" : "overlap",
            });
          }
      const pools = DOCKER_DEFAULT_POOLS.map((p) => parseCidr(p)!);
      const poolHits = items
        .filter((it) => !/^(docker|bridge|app|back|front)/i.test(it.name) && pools.some((p) => overlaps(p, it.c)))
        .map((it) => `${it.name} ${fmtCidr(it.c)}`);
      return { checked: items.length, conflictCount: conflicts.length, conflicts, mayCollideWithDockerDefaultPools: poolHits };
    },
  }),

  "docker-port-mapping-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ការផ្គូផ្គងច្រករបស់ Docker",
    ov: [
      "Validates -p / ports: mappings such as 8080:80, 127.0.0.1:53:53/udp, [::1]:80:80 and 8000-8010:8000-8010 and explains each one.",
      "ផ្ទៀងផ្ទាត់ការផ្គូផ្គង -p / ports: ដូច 8080:80, 127.0.0.1:53:53/udp, [::1]:80:80 និង 8000-8010:8000-8010 ហើយពន្យល់នីមួយៗ។",
    ],
    use: [
      "Use it to catch a typo such as 80800:80 or a range of different lengths before docker run fails.",
      "ប្រើវាដើម្បីចាប់កំហុសវាយដូច 80800:80 ឬជួរប្រវែងខុសគ្នា មុន docker run បរាជ័យ។",
    ],
    lim: lim(
      "ana",
      "Syntax only; whether a host port is free on your machine is not checked.",
      "វាក្យសម្ព័ន្ធតែប៉ុណ្ណោះ មិនពិនិត្យថាច្រក host ទំនេរលើម៉ាស៊ីនរបស់អ្នកទេ។",
    ),
    s: [
      { input: "8080:80\n127.0.0.1:53:53/udp\n[::1]:3000:3000" },
      { input: "80800:80\n8000-8010:9000-9005\n10.0.0.1.5:80:80\n80:80/icmp" },
    ],
    rel: ["docker-port-mapping-generator", "docker-port-conflict-detector", "docker-port-exposure-analyzer"],
    refs: NET_REFS,
    run: (_o, text) => {
      const rows = asLines(text).map((l) => {
        const p = parsePort(l);
        if (typeof p === "string") return { input: clip(l, 60), valid: false, problem: p };
        return {
          input: clip(l, 60),
          valid: true,
          hostIp: p.hostIp || "(all interfaces)",
          hostPorts: p.hostStart === null ? "random" : p.hostEnd === p.hostStart ? String(p.hostStart) : `${p.hostStart}-${p.hostEnd}`,
          containerPorts: p.ctrEnd === p.ctrStart ? String(p.ctrStart) : `${p.ctrStart}-${p.ctrEnd}`,
          protocol: p.proto,
        };
      });
      return { total: rows.length, invalid: rows.filter((r) => !r.valid).length, results: rows };
    },
  }),

  "docker-port-conflict-detector": mk({
    kh: "កម្មវិធីរកការជាន់គ្នានៃច្រករបស់ Docker",
    ov: [
      "Finds host ports published twice in a list or compose text, taking bind address and protocol into account (0.0.0.0 conflicts with a specific IP).",
      "រកច្រក host ដែលបោះផ្សាយពីរដង ក្នុងបញ្ជី ឬអត្ថបទ compose ដោយគិតអាសយដ្ឋាន bind និង protocol (0.0.0.0 ជាន់នឹង IP ជាក់លាក់)។",
    ],
    use: [
      "Paste ports lines from several services to see which would fail with 'port is already allocated'.",
      "បិទភ្ជាប់បន្ទាត់ ports ពីសេវាច្រើន ដើម្បីមើលថាមួយណានឹងបរាជ័យដោយ 'port is already allocated'។",
    ],
    lim: lim(
      "ana",
      "Only the pasted mappings are compared, not processes already listening on the host (check with ss -ltnp, lsof -i or netstat -ano).",
      "ប្រៀបធៀបតែការផ្គូផ្គងដែលបានបិទភ្ជាប់ មិនមែនដំណើរការដែលកំពុងស្តាប់លើ host ទេ (ពិនិត្យដោយ ss -ltnp, lsof -i ឬ netstat -ano)។",
    ),
    s: [
      { input: "web: 8080:80\napi: 8080:3000\ndb: 127.0.0.1:5432:5432\ndb2: 5432:5432" },
      { input: '- "53:53/udp"\n- "53:53/tcp"\n- "9000-9002:9000-9002"\n- "9001:80"' },
    ],
    rel: ["docker-port-mapping-validator", "docker-port-mapping-generator", "docker-port-exposure-analyzer"],
    refs: NET_REFS,
    run: (_o, text) => {
      const specs = extractPortSpecs(text);
      if (specs.length === 0) fail("bNoData", { what: "port mapping" });
      const seen: { line: number; spec: string; ip: string; port: number; proto: string }[] = [];
      const conflicts: Record<string, unknown>[] = [];
      const bad: string[] = [];
      for (const s of specs) {
        const p = parsePort(s.spec);
        if (typeof p === "string") {
          bad.push(`line ${s.line}: ${clip(s.spec, 40)} (${p})`);
          continue;
        }
        for (const port of hostPorts(p)) {
          for (const e of seen) {
            const sameIp = e.ip === (p.hostIp || "0.0.0.0") || e.ip === "0.0.0.0" || (p.hostIp || "0.0.0.0") === "0.0.0.0";
            if (e.port === port && e.proto === p.proto && sameIp && conflicts.length < 1000)
              conflicts.push({ port, protocol: p.proto, first: `line ${e.line} ${e.spec}`, second: `line ${s.line} ${s.spec}` });
          }
          if (seen.length < 50_000) seen.push({ line: s.line, spec: s.spec, ip: p.hostIp || "0.0.0.0", port, proto: p.proto });
        }
      }
      return { mappings: specs.length, conflictCount: conflicts.length, conflicts, unparsed: bad };
    },
  }),

  "docker-port-exposure-analyzer": mk({
    kh: "កម្មវិធីវិភាគការបង្ហាញច្រករបស់ Docker",
    ov: [
      "Rates published ports: all-interface binds, privileged ports below 1024 and well-known sensitive services (databases, Docker API, SSH).",
      "វាយតម្លៃច្រកដែលបោះផ្សាយ៖ bind គ្រប់ចំណុចប្រទាក់ ច្រកឯកសិទ្ធិក្រោម 1024 និងសេវាសំខាន់ដែលស្គាល់ (database, Docker API, SSH)។",
    ],
    use: [
      "Use it before deploying: a database published on 0.0.0.0 is reachable from the network, and Docker's rules bypass ufw.",
      "ប្រើវាមុនដាក់ពង្រាយ៖ database ដែលបោះផ្សាយលើ 0.0.0.0 អាចចូលបានពីបណ្តាញ ហើយច្បាប់ Docker រំលង ufw។",
    ],
    lim: lim(
      "sec",
      "Judged by port number only; a service on an unusual port is not recognised.",
      "វិនិច្ឆ័យតាមលេខច្រកតែប៉ុណ្ណោះ សេវាលើច្រកមិនធម្មតាមិនត្រូវបានស្គាល់ទេ។",
    ),
    s: [
      { input: "-p 5432:5432\n-p 127.0.0.1:6379:6379\n-p 80:80" },
      { input: '- "2375:2375"\n- "22:22"\n- "[::1]:9200:9200"\n- "8443:443"' },
    ],
    rel: ["docker-exposed-port-security-analyzer", "docker-port-mapping-generator", "docker-firewall-configuration-generator"],
    refs: NET_REFS,
    run: (_o, text) => {
      const r = analyzePorts(text);
      if (r.mappings === 0) fail("bNoData", { what: "port mapping" });
      const findings = r.findings;
      return {
        mappings: r.mappings,
        high: findings.filter((f) => f.level === "high").length,
        findings,
        advice:
          "Bind to 127.0.0.1 (or a private IP) unless the service must be public; remember that published ports bypass ufw/firewalld rules, use the DOCKER-USER chain.",
      };
    },
  }),

  "docker-container-connectivity-test-generator": mk({
    kh: "កម្មវិធីបង្កើតការសាកល្បងការតភ្ជាប់ container",
    ov: [
      "Writes read-only connectivity checks from one container to another target: DNS lookup, TCP port test, HTTP request, ping and a netshoot one-off.",
      "សរសេរការត្រួតពិនិត្យការតភ្ជាប់បានតែអានពី container មួយទៅគោលដៅមួយទៀត៖ DNS, សាកល្បងច្រក TCP, HTTP, ping និង netshoot មួយដង។",
    ],
    use: [
      "Use it to prove whether a name resolves and a port answers before you blame the application.",
      "ប្រើវាដើម្បីបញ្ជាក់ថាឈ្មោះដោះស្រាយបាន និងច្រកឆ្លើយតប មុនបន្ទោសកម្មវិធី។",
    ],
    lim: lim(
      "gen",
      "Tools such as nc, curl or ping must exist in the source image; the netshoot variant starts a temporary container on the same network.",
      "ឧបករណ៍ដូច nc, curl ឬ ping ត្រូវមានក្នុងរូបភាពប្រភព៖ ម៉ាស៊ីន netshoot ចាប់ផ្តើម container បណ្តោះអាសន្នលើបណ្តាញដូចគ្នា។",
    ),
    input: false,
    opts: [
      tx("from", "web", "Source container.", "container ប្រភព។"),
      tx("target", "db", "Target host name or IP.", "ឈ្មោះ host ឬ IP គោលដៅ។"),
      nu("port", 5432, 1, 65535, "Target port.", "ច្រកគោលដៅ។"),
      tx("network", "appnet", "Network name for the one-off netshoot container.", "ឈ្មោះបណ្តាញសម្រាប់ container netshoot។"),
      O.shell,
    ],
    s: [
      { from: "web", target: "db", port: 5432 },
      { from: "api", target: "cache.internal", port: 6379, network: "backend", shell: "powershell" },
    ],
    rel: ["docker-network-troubleshooting-tool", "docker-network-inspect-json-viewer", "docker-port-mapping-validator"],
    refs: NET_REFS,
    run: (o) => {
      const shell = shellOf(o);
      const from = dockerName("from", o.str("from", "web") ?? "");
      const t = plain("target", o.str("target", "db") ?? "");
      if (!/^[A-Za-z0-9._:[\]-]{1,253}$/.test(t)) fail("bBadValue", { name: "target", detail: clip(t, 40) });
      const port = o.int("port", 5432, 1, 65535);
      const net = dockerName("network", o.str("network", "appnet") ?? "");
      const ex = (...a: string[]) => line(shell, "docker", "exec", from, ...a);
      return out(
        join(
          head(shell, `Connectivity ${from} -> ${t}:${port}`, "Linux, macOS, Windows"),
          cmt("All commands below only read or probe; they change nothing."),
          cmt("1. Is the container on a network that can see the target?"),
          line(shell, "docker", "inspect", "--format", "{{json .NetworkSettings.Networks}}", from),
          cmt("2. DNS from inside the container:"),
          ex("getent", "hosts", t),
          cmt("3. TCP port (needs nc in the image):"),
          ex("nc", "-zv", "-w", "3", t, String(port)),
          cmt("4. HTTP (needs curl or wget in the image):"),
          ex("curl", "-sv", "--max-time", "5", "-o", "/dev/null", `http://${t}:${port}/`),
          cmt("5. ICMP (many networks block it; a failed ping alone proves nothing):"),
          ex("ping", "-c", "3", t),
          cmt("6. Without tools in the image: a temporary container on the same network:"),
          block(
            shell,
            ["docker", "run", "--rm", "-it"],
            [["--network", net]],
            ["nicolaka/netshoot", "nc", "-zv", "-w", "3", t, String(port)],
          ),
        ),
        "connectivity-test.sh",
      );
    },
  }),

  "docker-network-troubleshooting-tool": mk({
    kh: "ឧបករណ៍ដោះស្រាយបញ្ហាបណ្តាញ Docker",
    ov: [
      "Matches a pasted error message against known Docker networking failures and returns the cause with read-only diagnosis commands and the fix.",
      "ផ្គូផ្គងសារកំហុសដែលបានបិទភ្ជាប់ជាមួយបញ្ហាបណ្តាញ Docker ដែលស្គាល់ ហើយឲ្យមូលហេតុ ពាក្យបញ្ជាវិនិច្ឆ័យបានតែអាន និងដំណោះស្រាយ។",
    ],
    use: [
      "Paste the error from docker run, docker compose up or a container log, such as 'port is already allocated' or 'Pool overlaps'.",
      "បិទភ្ជាប់កំហុសពី docker run, docker compose up ឬកំណត់ហេតុ container ដូច 'port is already allocated' ឬ 'Pool overlaps'។",
    ],
    lim: lim(
      "ana",
      "Matching is by message text; an error that is not in the table gets generic advice, not a diagnosis.",
      "ការផ្គូផ្គងតាមអត្ថបទសារ កំហុសដែលមិនមានក្នុងតារាងទទួលបានដំបូន្មានទូទៅ មិនមែនការវិនិច្ឆ័យទេ។",
    ),
    s: [
      {
        input:
          "Error response from daemon: driver failed programming external connectivity on endpoint web: Bind for 0.0.0.0:8080 failed: port is already allocated",
      },
      { input: "Error response from daemon: Pool overlaps with other one on this address space\ncurl: (6) Could not resolve host: db" },
    ],
    rel: ["docker-container-connectivity-test-generator", "docker-port-conflict-detector", "docker-network-ip-conflict-detector"],
    refs: NET_REFS,
    run: (_o, text) => {
      const RULES: [RegExp, string, string, string][] = [
        [
          /port is already allocated|address already in use|bind for .* failed/i,
          "portInUse",
          "Another container or host process already uses that host port.",
          "docker ps --format '{{.Names}} {{.Ports}}'; ss -ltnp | grep :PORT   (Windows: netstat -ano | findstr :PORT). Change the host side of -p or stop the other process.",
        ],
        [
          /pool overlaps with other one/i,
          "poolOverlap",
          "The subnet you asked for overlaps an existing Docker network.",
          "docker network ls; docker network inspect NAME --format '{{json .IPAM.Config}}'. Pick another subnet or remove the unused network.",
        ],
        [
          /could not find an available, non-overlapping ipv4 address pool/i,
          "poolsExhausted",
          "Docker has no free address pool left for new networks.",
          "docker network prune (after review) or set default-address-pools in daemon.json with smaller blocks.",
        ],
        [
          /could not resolve host|name or service not known|temporary failure in name resolution|no such host/i,
          "dnsFail",
          "The name does not resolve: the containers may not share a user-defined network or DNS servers are unreachable.",
          "docker network inspect NET; docker exec CTR cat /etc/resolv.conf. Put both containers on one user-defined network (the default bridge has no name resolution).",
        ],
        [
          /connection refused/i,
          "connRefused",
          "The target answers but nothing listens on that address or port (often the app binds to 127.0.0.1 inside the container).",
          "docker exec CTR ss -ltn. Make the app listen on 0.0.0.0 and use the container port, not the published host port.",
        ],
        [
          /no route to host|network is unreachable|connect: network is down/i,
          "noRoute",
          "There is no route: wrong network, an internal network, or a firewall rule.",
          "docker network inspect NET (check Internal); iptables -S DOCKER-USER; check the VPN subnet overlap.",
        ],
        [
          /network .* not found|no such network/i,
          "netMissing",
          "The network does not exist (external network never created or removed by a prune).",
          "docker network ls; create it with docker network create NAME.",
        ],
        [
          /network .* has active endpoints/i,
          "activeEndpoints",
          "Containers are still attached, so the network cannot be removed.",
          "docker network inspect NET --format '{{range .Containers}}{{.Name}} {{end}}'; stop or disconnect them first.",
        ],
        [
          /timeout|timed out|i\/o timeout/i,
          "timeout",
          "Packets are dropped: firewall, MTU mismatch (VPN) or a proxy.",
          "Try lowering the network MTU (--opt com.docker.network.driver.mtu=1400); check proxy settings in daemon and client.",
        ],
        [
          /x509|certificate/i,
          "tlsCert",
          "A TLS certificate problem, often a corporate proxy. Fix the trust store; do not disable verification.",
          "Install the proxy CA into the host/daemon trust store; see the Docker proxy configuration generator.",
        ],
        [
          /iptables|ip6tables/i,
          "iptables",
          "Docker could not program firewall rules (chains missing after a firewall restart).",
          "sudo systemctl restart docker after the firewall service; check that iptables/nftables backend matches.",
        ],
        [
          /invalid ip|not a valid ipv4|user specified ip address is supported only when connecting to networks with user configured subnets/i,
          "staticIp",
          "A static IP needs a user-defined network that has an explicit subnet.",
          "Create the network with --subnet and then use --ip.",
        ],
      ];
      const lines = text.split(/\r?\n/).slice(0, 5000);
      const hits: Record<string, unknown>[] = [];
      for (const [re, code, cause, fix] of RULES) {
        const li = lines.findIndex((l) => re.test(l));
        if (li >= 0) hits.push({ code, line: li + 1, matched: clip(lines[li].trim(), 120), cause, readOnlyCheckAndFix: fix });
      }
      return {
        matches: hits.length,
        diagnosis: hits.length
          ? hits
          : [
              {
                code: "unknown",
                cause: "No known pattern matched.",
                readOnlyCheckAndFix: "docker network ls; docker network inspect NET; docker logs CTR; docker exec CTR cat /etc/resolv.conf",
              },
            ],
      };
    },
  }),

  "docker-firewall-configuration-generator": mk({
    kh: "កម្មវិធីបង្កើតការកំណត់ firewall សម្រាប់ Docker",
    ov: [
      "Writes firewall rules that really restrict published container ports: DOCKER-USER iptables rules, ufw-docker style notes, firewalld and Windows Firewall.",
      "សរសេរច្បាប់ firewall ដែលរឹតត្បិតច្រក container ដែលបោះផ្សាយពិតប្រាកដ៖ ច្បាប់ iptables DOCKER-USER, firewalld និង Windows Firewall។",
    ],
    use: [
      "Use it to allow a published port only from one address or subnet. Plain ufw rules do not filter published container ports.",
      "ប្រើវាដើម្បីអនុញ្ញាតច្រកដែលបោះផ្សាយតែពីអាសយដ្ឋាន ឬ subnet មួយ។ ច្បាប់ ufw ធម្មតាមិនត្រងច្រក container ទេ។",
    ],
    lim: lim(
      "gen",
      "DOCKER-USER rules are evaluated after DNAT, so match the container port (--ctorigdstport for the published one). Rules are not persistent until you save them; test from a second session so you cannot lock yourself out.",
      "ច្បាប់ DOCKER-USER ត្រូវបានវាយតម្លៃក្រោយ DNAT ដូច្នេះត្រូវផ្គូផ្គងច្រក container។ ច្បាប់មិនស្ថិតស្ថេរទេ លុះត្រាតែរក្សាទុក ត្រូវសាកល្បងពីវគ្គទីពីរ ដើម្បីកុំបិទខ្លួនឯង។",
    ),
    input: false,
    opts: [
      nu("hostPort", 8080, 1, 65535, "Published host port.", "ច្រក host ដែលបោះផ្សាយ។"),
      nu("containerPort", 80, 1, 65535, "Container port behind it.", "ច្រក container ពីក្រោយ។"),
      tx("allowFrom", "10.0.0.0/24", "Allowed source address or CIDR.", "អាសយដ្ឋាន ឬ CIDR ប្រភពដែលអនុញ្ញាត។"),
      se("backend", ["iptables", "firewalld", "windows"], "iptables", "Firewall backend.", "firewall backend។"),
      se("proto", ["tcp", "udp"], "tcp", "Protocol.", "Protocol។"),
    ],
    s: [
      { hostPort: 8080, containerPort: 80, allowFrom: "10.0.0.0/24", backend: "iptables", proto: "tcp" },
      { hostPort: 5432, containerPort: 5432, allowFrom: "192.168.1.20", backend: "firewalld", proto: "tcp" },
    ],
    rel: ["docker-port-exposure-analyzer", "docker-port-mapping-generator", "docker-network-troubleshooting-tool"],
    refs: NET_REFS,
    run: (o) => {
      const hp = o.int("hostPort", 8080, 1, 65535);
      const cp = o.int("containerPort", 80, 1, 65535);
      const src = needCidr((o.str("allowFrom", "") ?? "").trim(), "allowFrom");
      if (src.v !== 4) fail("bBadValue", { name: "allowFrom", detail: "IPv4 expected" });
      const proto = o.choice("proto", ["tcp", "udp"] as const, "tcp");
      const be = o.choice("backend", ["iptables", "firewalld", "windows"] as const, "iptables");
      const s = fmtCidr(src);
      let body = "";
      if (be === "iptables")
        body = [
          cmt("Linux, run as root. Read-only first:", "  iptables -S DOCKER-USER"),
          `iptables -I DOCKER-USER -p ${proto} -m conntrack --ctorigdstport ${hp} --ctdir ORIGINAL -j DROP`,
          `iptables -I DOCKER-USER -p ${proto} -s ${s} -m conntrack --ctorigdstport ${hp} --ctdir ORIGINAL -j ACCEPT`,
          cmt(
            `(the ACCEPT is inserted last so it sits first; container port ${cp} is the DNAT target)`,
            "Persist: iptables-save > /etc/iptables/rules.v4 (Debian: netfilter-persistent save)",
            "Undo: repeat the commands with -D instead of -I",
          ),
        ].join("\n");
      else if (be === "firewalld")
        body = [
          cmt("Linux with firewalld: docker zone and a rich rule.", "Read-only first: firewall-cmd --list-all --zone=docker"),
          `firewall-cmd --permanent --zone=public --add-rich-rule='rule family="ipv4" source address="${s}" port port="${hp}" protocol="${proto}" accept'`,
          "firewall-cmd --reload",
          cmt(
            "Published ports reach containers through the docker zone; if a port stays open, add a deny rule to DOCKER-USER with firewall-cmd --direct.",
          ),
        ].join("\n");
      else
        body = [
          cmt(
            "Windows host: Docker Desktop publishes ports through the VM, so filter on the Windows side.",
            "Read-only first: Get-NetFirewallRule -DisplayName 'Docker*'",
          ),
          `New-NetFirewallRule -DisplayName 'Docker ${proto} ${hp} from ${s}' -Direction Inbound -Protocol ${proto.toUpperCase()} -LocalPort ${hp} -RemoteAddress ${s} -Action Allow`,
          cmt("Undo: Remove-NetFirewallRule -DisplayName 'Docker " + proto + " " + hp + " from " + s + "'"),
        ].join("\n");
      return out(
        join(
          cmt(
            "Firewall plan for published port " + hp + "/" + proto + " (container port " + cp + ")",
            "Keep a second SSH session open while you test.",
          ),
          body,
        ),
        "docker-firewall.sh",
      );
    },
  }),
};
