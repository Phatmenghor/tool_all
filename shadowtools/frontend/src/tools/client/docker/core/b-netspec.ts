/* Agent B: shared network spec reading and rendering (docker network create command and Compose networks block). */
import { block, dockerName, fail, listOpt, plain, yq, type Opts, type Shell } from "./b-kit";
import { containsAddr, fmtCidr, hasHostBits, parseAddr, parseCidr, type Cidr } from "./b-net";

export interface NetSpec {
  name: string;
  driver: string;
  subnet: string;
  gateway: string;
  ipRange: string;
  ipv6Subnet: string;
  internal: boolean;
  attachable: boolean;
  mtu: number;
  labels: string[];
  parent: string;
  mode: string;
  opts: [string, string][];
}

function ipOf(c: Cidr): string {
  return fmtCidr(c);
}

/** Reads and validates the shared network options. Throws a translated error for values that can never work. */
export function readNet(o: Opts, driver: string, over: Partial<NetSpec> = {}): NetSpec {
  const name = dockerName("name", o.str("name", "appnet") ?? "appnet");
  const subnet = (o.str("subnet", "") ?? "").trim();
  const gateway = (o.str("gateway", "") ?? "").trim();
  const ipRange = (o.str("ipRange", "") ?? "").trim();
  const ipv6Subnet = (o.str("ipv6Subnet", "") ?? "").trim();
  const sn = subnet ? parseCidr(subnet) : null;
  if (subnet && (!sn || sn.v !== 4)) fail("bBadValue", { name: "subnet", detail: "IPv4 CIDR expected" });
  if (sn && hasHostBits(sn)) fail("bBadValue", { name: "subnet", detail: `host bits set, use ${ipOf(sn)}` });
  if (gateway) {
    const g = parseAddr(gateway);
    if (!g || g.v !== 4) fail("bBadValue", { name: "gateway", detail: "IPv4 address expected" });
    if (!sn) fail("bBadValue", { name: "gateway", detail: "needs a subnet" });
    if (!containsAddr(sn, 4, g.n) || g.n === sn.network || g.n === sn.last)
      fail("bBadValue", { name: "gateway", detail: "must be a host address inside the subnet" });
  }
  if (ipRange) {
    const r = parseCidr(ipRange);
    if (!r || r.v !== 4) fail("bBadValue", { name: "ipRange", detail: "IPv4 CIDR expected" });
    if (!sn) fail("bBadValue", { name: "ipRange", detail: "needs a subnet" });
    if (r.network < sn.network || r.last > sn.last) fail("bBadValue", { name: "ipRange", detail: "must lie inside the subnet" });
  }
  if (ipv6Subnet) {
    const s6 = parseCidr(ipv6Subnet);
    if (!s6 || s6.v !== 6) fail("bBadValue", { name: "ipv6Subnet", detail: "IPv6 CIDR expected" });
  }
  const labels = listOpt(o, "labels").map((l) => plain("labels", l));
  for (const l of labels) if (!/^[^=\s]+=?.*$/.test(l)) fail("bBadValue", { name: "labels", detail: "key=value expected" });
  return {
    name,
    driver,
    subnet,
    gateway,
    ipRange,
    ipv6Subnet,
    internal: o.bool("internal", false),
    attachable: o.bool("attachable", false),
    mtu: o.int("mtu", 0, 0, 9216),
    labels,
    parent: plain("parent", o.str("parent", "") ?? ""),
    mode: o.str("mode", "") ?? "",
    opts: [],
    ...over,
  };
}

/** `docker network create` command for the spec. */
export function createCommand(shell: Shell, s: NetSpec): string {
  const opt = [...s.opts];
  if (s.mtu > 0) opt.push(["com.docker.network.driver.mtu", String(s.mtu)]);
  if (s.driver === "macvlan" || s.driver === "ipvlan") {
    if (s.parent) opt.push(["parent", s.parent]);
    if (s.mode) opt.push([`${s.driver}_mode`, s.mode]);
  }
  return block(
    shell,
    ["docker", "network", "create"],
    [
      ["--driver", s.driver],
      s.subnet && ["--subnet", s.subnet],
      s.gateway && ["--gateway", s.gateway],
      s.ipRange && ["--ip-range", s.ipRange],
      s.ipv6Subnet && ["--ipv6"],
      s.ipv6Subnet && ["--subnet", s.ipv6Subnet],
      s.internal && ["--internal"],
      s.attachable && ["--attachable"],
      ...opt.map((kv) => ["--opt", `${kv[0]}=${kv[1]}`]),
      ...s.labels.map((l) => ["--label", l]),
    ],
    [s.name],
  );
}

/** The `networks:` block of a Compose file for the spec (`external` only references an existing network). */
export function composeNetwork(s: NetSpec, external = false): string {
  const L: string[] = ["networks:", `  ${yq(s.name)}:`];
  if (external) {
    L.push("    external: true");
    return L.join("\n");
  }
  L.push(`    driver: ${yq(s.driver)}`);
  const opt = [...s.opts];
  if (s.mtu > 0) opt.push(["com.docker.network.driver.mtu", String(s.mtu)]);
  if (s.driver === "macvlan" || s.driver === "ipvlan") {
    if (s.parent) opt.push(["parent", s.parent]);
    if (s.mode) opt.push([`${s.driver}_mode`, s.mode]);
  }
  if (opt.length) {
    L.push("    driver_opts:");
    for (const [k, v] of opt) L.push(`      ${yq(k)}: ${JSON.stringify(v)}`);
  }
  if (s.ipv6Subnet) L.push("    enable_ipv6: true");
  if (s.internal) L.push("    internal: true");
  if (s.attachable) L.push("    attachable: true");
  if (s.subnet || s.ipv6Subnet) {
    L.push("    ipam:", "      driver: default", "      config:");
    if (s.subnet) {
      L.push(`        - subnet: ${yq(s.subnet)}`);
      if (s.ipRange) L.push(`          ip_range: ${yq(s.ipRange)}`);
      if (s.gateway) L.push(`          gateway: ${yq(s.gateway)}`);
    }
    if (s.ipv6Subnet) L.push(`        - subnet: ${yq(s.ipv6Subnet)}`);
  }
  if (s.labels.length) {
    L.push("    labels:");
    for (const l of s.labels) {
      const i = l.indexOf("=");
      L.push(`      ${yq(i < 0 ? l : l.slice(0, i))}: ${JSON.stringify(i < 0 ? "" : l.slice(i + 1))}`);
    }
  }
  return L.join("\n");
}
