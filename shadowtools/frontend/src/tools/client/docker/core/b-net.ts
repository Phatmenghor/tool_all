/* Agent B: CIDR arithmetic (IPv4 and IPv6, exact with BigInt) and `-p` port mapping parsing for the networking and security tools. */
import { compressedV6, formatV4, parseV4, parseV6, type Version } from "../../shared/ip";

export interface Cidr {
  v: Version;
  bits: number;
  prefix: number;
  /** The address as written (may have host bits set). */
  addr: bigint;
  network: bigint;
  last: bigint;
}

export const fmtAddr = (v: Version, n: bigint): string => (v === 4 ? formatV4(n) : compressedV6(n));
export const parseAddr = (s: string): { v: Version; n: bigint } | null => {
  const a = parseV4(s);
  if (a !== null) return { v: 4, n: a };
  const b = parseV6(s);
  return b !== null ? { v: 6, n: b } : null;
};

/** Parses `10.0.0.0/24`, `fd00::/64` or a bare address (host route). Returns null when it is not a valid CIDR. */
export function parseCidr(text: string): Cidr | null {
  const s = text.trim();
  if (!s || s.length > 60) return null;
  const [a, p, extra] = s.split("/");
  if (extra !== undefined) return null;
  const ad = parseAddr(a);
  if (!ad) return null;
  const bits = ad.v === 4 ? 32 : 128;
  let prefix = bits;
  if (p !== undefined) {
    if (!/^\d{1,3}$/.test(p)) return null;
    prefix = Number(p);
    if (prefix > bits) return null;
  }
  const hostBits = BigInt(bits - prefix);
  const mask = ((1n << BigInt(bits)) - 1n) ^ ((1n << hostBits) - 1n);
  const network = ad.n & mask;
  return { v: ad.v, bits, prefix, addr: ad.n, network, last: network | ((1n << hostBits) - 1n) };
}

export const size = (c: Cidr): bigint => c.last - c.network + 1n;
export const hasHostBits = (c: Cidr): boolean => c.addr !== c.network;
export const contains = (outer: Cidr, inner: Cidr): boolean =>
  outer.v === inner.v && inner.network >= outer.network && inner.last <= outer.last;
export const containsAddr = (c: Cidr, v: Version, n: bigint): boolean => c.v === v && n >= c.network && n <= c.last;
export const overlaps = (a: Cidr, b: Cidr): boolean => a.v === b.v && a.network <= b.last && b.network <= a.last;
export const fmtCidr = (c: Cidr): string => `${fmtAddr(c.v, c.network)}/${c.prefix}`;
/** Dotted netmask of an IPv4 prefix. */
export const netmask = (prefix: number): string => formatV4(prefix === 0 ? 0n : ((1n << 32n) - 1n) ^ ((1n << BigInt(32 - prefix)) - 1n));
export const wildcard = (prefix: number): string => formatV4((1n << BigInt(32 - prefix)) - 1n);
/** Prefix length of a dotted netmask such as 255.255.255.0, or null when the mask is not contiguous. */
export function prefixOfMask(mask: string): number | null {
  const n = parseV4(mask);
  if (n === null) return null;
  const inv = ~n & 0xffffffffn;
  if ((inv & (inv + 1n)) !== 0n) return null;
  return 32 - inv.toString(2).replace(/^0+$/, "").length;
}

/** Smallest list of CIDR blocks that covers exactly [start, end]. */
export function rangeToCidrs(v: Version, start: bigint, end: bigint): Cidr[] {
  const bits = v === 4 ? 32 : 128;
  const res: Cidr[] = [];
  let cur = start;
  while (cur <= end) {
    let len = 0;
    // Largest block aligned at `cur` that still fits before `end`.
    while (len < bits && (cur & ((1n << BigInt(len + 1)) - 1n)) === 0n && cur + (1n << BigInt(len + 1)) - 1n <= end) len += 1;
    const c = parseCidr(`${fmtAddr(v, cur)}/${bits - len}`);
    if (!c) break;
    res.push(c);
    cur += 1n << BigInt(len);
    if (res.length > 4096) break;
  }
  return res;
}

/** Splits a network into subnets of a longer prefix (at most `max` results). */
export function splitCidr(c: Cidr, newPrefix: number, max = 1024): { subnets: Cidr[]; total: bigint } {
  const step = 1n << BigInt(c.bits - newPrefix);
  const total = size(c) / step;
  const subnets: Cidr[] = [];
  for (let i = 0n; i < total && subnets.length < max; i += 1n) {
    const n = c.network + i * step;
    subnets.push({ v: c.v, bits: c.bits, prefix: newPrefix, addr: n, network: n, last: n + step - 1n });
  }
  return { subnets, total };
}

/** Docker's default address pools: 172.17.0.0/12-ish for docker0 and user networks (/16 each) and 192.168.0.0/16 (/20 each). */
export const DOCKER_DEFAULT_POOLS = ["172.17.0.0/16", "172.18.0.0/15", "172.20.0.0/14", "172.24.0.0/14", "172.28.0.0/14", "192.168.0.0/16"];
export const RFC1918 = ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"];

// ------------------------------------------------------------------------------------------------- ports
export interface PortMap {
  raw: string;
  hostIp: string;
  hostStart: number | null;
  hostEnd: number | null;
  ctrStart: number;
  ctrEnd: number;
  proto: "tcp" | "udp" | "sctp";
}

function portRange(s: string): [number, number] | null {
  const m = /^(\d{1,5})(?:-(\d{1,5}))?$/.exec(s);
  if (!m) return null;
  const a = Number(m[1]);
  const b = m[2] === undefined ? a : Number(m[2]);
  if (a < 1 || b < a || b > 65_535) return null;
  return [a, b];
}

/** Parses a `-p` / compose short-syntax mapping: `[ip:][host[-end]:]container[-end][/proto]`. Returns an error code string on failure. */
export function parsePort(rawIn: string): PortMap | string {
  let raw = rawIn.trim().replace(/^["']|["']$/g, "");
  if (!raw) return "empty";
  let proto: PortMap["proto"] = "tcp";
  const pm = /\/([A-Za-z]+)$/.exec(raw);
  if (pm) {
    const p = pm[1].toLowerCase();
    if (p !== "tcp" && p !== "udp" && p !== "sctp") return `badProtocol: ${pm[1]}`;
    proto = p;
    raw = raw.slice(0, pm.index);
  }
  let hostIp = "";
  const ip6 = /^\[([^\]]+)\]:(.*)$/.exec(raw);
  if (ip6) {
    if (parseV6(ip6[1]) === null) return `badIp: ${ip6[1]}`;
    hostIp = ip6[1];
    raw = ip6[2];
  }
  const parts = raw.split(":");
  if (!ip6 && parts.length >= 3) {
    const cand = parts.slice(0, parts.length - 2).join(":");
    if (parseV4(cand) === null) return `badIp: ${cand}`;
    hostIp = cand;
    parts.splice(0, parts.length - 2);
  } else if (ip6 && parts.length > 2) return "tooManyColons";
  if (parts.length > 2) return "tooManyColons";
  const ctr = portRange(parts[parts.length - 1]);
  if (!ctr) return `badContainerPort: ${parts[parts.length - 1]}`;
  let host: [number, number] | null = null;
  if (parts.length === 2 && parts[0] !== "") {
    host = portRange(parts[0]);
    if (!host) return `badHostPort: ${parts[0]}`;
    if (host[1] - host[0] !== ctr[1] - ctr[0] && host[1] !== host[0]) return "rangeLengthMismatch";
  }
  return {
    raw: rawIn.trim(),
    hostIp,
    hostStart: host ? host[0] : null,
    hostEnd: host ? host[1] : null,
    ctrStart: ctr[0],
    ctrEnd: ctr[1],
    proto,
  };
}

/** Well-known ports that should rarely be published to every interface. */
export const RISKY_PORTS: Record<number, string> = {
  21: "FTP (clear text)",
  22: "SSH",
  23: "Telnet",
  25: "SMTP",
  139: "NetBIOS",
  389: "LDAP",
  445: "SMB",
  1433: "Microsoft SQL Server",
  2181: "ZooKeeper",
  2375: "Docker API without TLS (full host control)",
  2376: "Docker API (TLS)",
  2379: "etcd client",
  2380: "etcd peer",
  3306: "MySQL / MariaDB",
  3389: "RDP",
  5432: "PostgreSQL",
  5601: "Kibana",
  5672: "AMQP (RabbitMQ)",
  5900: "VNC",
  5984: "CouchDB",
  6379: "Redis",
  6443: "Kubernetes API",
  8500: "Consul",
  9042: "Cassandra",
  9092: "Kafka",
  9200: "Elasticsearch HTTP",
  9300: "Elasticsearch transport",
  10250: "Kubelet API",
  11211: "Memcached",
  15672: "RabbitMQ management",
  27017: "MongoDB",
};

/** Expands a mapping to the list of host ports (capped). */
export function hostPorts(p: PortMap, cap = 2000): number[] {
  if (p.hostStart === null || p.hostEnd === null) return [];
  const r: number[] = [];
  for (let i = p.hostStart; i <= p.hostEnd && r.length < cap; i += 1) r.push(i);
  return r;
}
export const bindsAll = (p: PortMap): boolean =>
  p.hostIp === "" || p.hostIp === "0.0.0.0" || p.hostIp === "::" || p.hostIp === "0:0:0:0:0:0:0:0";
export const isLoopback = (ip: string): boolean => ip === "::1" || ip.startsWith("127.");

/** Finds port mappings in pasted text: `-p 8080:80`, `--publish=...`, compose list items (`- "8080:80"`), `service: 8080:80` or bare lines. */
export function extractPortSpecs(text: string): { line: number; spec: string }[] {
  const res: { line: number; spec: string }[] = [];
  const lines = text.split(/\r?\n/);
  const bare = /^[[\]0-9a-fA-F:.-]+(?:\/(?:tcp|udp|sctp))?$/i;
  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i].trim();
    if (!l || l.startsWith("#")) continue;
    let found = false;
    for (const m of l.matchAll(/(?:^|\s)(?:-p|--publish)(?:\s+|=)["']?([^\s"']+)/g)) {
      res.push({ line: i + 1, spec: m[1] });
      found = true;
    }
    if (found) continue;
    const item = /^-\s*["']?([^\s"']+)["']?\s*(?:#.*)?$/.exec(l);
    const cand = item ? item[1] : (/^[\w.-]+:\s*["']?([^\s"']+)["']?$/.exec(l)?.[1] ?? l);
    if (bare.test(cand) && /\d/.test(cand)) res.push({ line: i + 1, spec: cand });
    if (res.length > 100_000) break;
  }
  return res;
}

export interface PortFinding {
  line: number;
  spec: string;
  level: "high" | "medium" | "info" | "ok" | "error";
  notes: string;
}
/** Rates every port mapping found in pasted text (shared by the network and security analyzers). */
export function analyzePorts(text: string): { mappings: number; findings: PortFinding[] } {
  const specs = extractPortSpecs(text);
  const findings: PortFinding[] = [];
  for (const s of specs.slice(0, 5000)) {
    const p = parsePort(s.spec);
    const spec = s.spec.length > 40 ? `${s.spec.slice(0, 40)}...` : s.spec;
    if (typeof p === "string") {
      findings.push({ line: s.line, spec, level: "error", notes: p });
      continue;
    }
    const all = bindsAll(p);
    const hit = Object.keys(RISKY_PORTS)
      .map(Number)
      .find((r) => r >= p.ctrStart && r <= p.ctrEnd);
    const notes: string[] = [];
    if (all) notes.push("published on every interface");
    if (isLoopback(p.hostIp)) notes.push("loopback only");
    if (hit !== undefined) notes.push(RISKY_PORTS[hit]);
    if (p.hostStart !== null && p.hostStart < 1024) notes.push("privileged host port");
    if (p.hostStart !== null && p.hostEnd !== null && p.hostEnd - p.hostStart > 100) notes.push("very large range");
    findings.push({
      line: s.line,
      spec,
      level: hit !== undefined && all ? "high" : hit !== undefined ? "medium" : all ? "info" : "ok",
      notes: notes.join("; ") || "bound to a specific address",
    });
  }
  return { mappings: specs.length, findings };
}
