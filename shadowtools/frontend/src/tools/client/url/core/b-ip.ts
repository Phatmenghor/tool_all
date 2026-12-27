/* IP address parsing and classification for the SSRF, private, loopback and reserved detectors.
 * IPv4 follows the WHATWG URL host parser: decimal (2130706433), octal (0177.0.0.1), hex (0x7f.1) and short forms are accepted
 * because browsers and many HTTP clients resolve them to the same address. IPv6 supports compression, embedded IPv4 and zones. */

export type IpForm =
  "dotted" | "decimal" | "octal" | "hex" | "mixed-radix" | "short" | "ipv6" | "ipv4-mapped" | "ipv4-compatible" | "nat64";

export interface ParsedIp {
  version: 4 | 6;
  /** 4 or 16 bytes. */
  bytes: number[];
  form: IpForm;
  canonical: string;
  /** True when the written form differs from plain dotted decimal (an obfuscation signal). */
  obfuscated: boolean;
}

function parseV4Part(p: string): { n: number; radix: 8 | 10 | 16 } | null {
  if (p === "") return null;
  if (/^0[xX][0-9a-fA-F]*$/.test(p)) {
    const h = p.slice(2);
    if (h.length > 8) return null;
    return { n: h === "" ? 0 : parseInt(h, 16), radix: 16 };
  }
  if (/^0[0-7]+$/.test(p)) {
    if (p.length > 12) return null;
    return { n: parseInt(p, 8), radix: 8 };
  }
  if (/^0\d/.test(p)) return null;
  if (/^\d+$/.test(p)) {
    if (p.length > 10) return null;
    return { n: parseInt(p, 10), radix: 10 };
  }
  return null;
}

export function parseIpv4(host: string): ParsedIp | null {
  if (!host) return null;
  let parts = host.split(".");
  if (parts.length > 1 && parts[parts.length - 1] === "") parts = parts.slice(0, -1);
  if (parts.length < 1 || parts.length > 4) return null;
  const nums = parts.map(parseV4Part);
  if (nums.some((x) => x === null)) return null;
  const vals = nums as { n: number; radix: 8 | 10 | 16 }[];
  for (let i = 0; i < vals.length - 1; i += 1) if (vals[i].n > 255) return null;
  const last = vals[vals.length - 1].n;
  if (last >= 256 ** (5 - vals.length)) return null;
  let ip = last;
  for (let i = 0; i < vals.length - 1; i += 1) ip += vals[i].n * 256 ** (3 - i);
  const bytes = [Math.floor(ip / 16777216) % 256, Math.floor(ip / 65536) % 256, Math.floor(ip / 256) % 256, ip % 256];
  const radixes = new Set(vals.map((v) => v.radix));
  const hasDec = radixes.has(10);
  let form: IpForm = "dotted";
  if (vals.length < 4) form = vals.length === 1 ? (radixes.has(16) ? "hex" : radixes.has(8) ? "octal" : "decimal") : "short";
  else if (radixes.size === 1 && !hasDec) form = radixes.has(16) ? "hex" : "octal";
  else if (radixes.size > 1) form = "mixed-radix";
  else if (parts.length === 4 && parts.some((p) => /^0\d/.test(p))) form = "octal";
  const canonical = bytes.join(".");
  return { version: 4, bytes, form, canonical, obfuscated: form !== "dotted" || host.endsWith(".") };
}

export function parseIpv6(raw: string): ParsedIp | null {
  let s = raw.trim();
  if (s.startsWith("[") && s.endsWith("]")) s = s.slice(1, -1);
  const zone = s.indexOf("%");
  if (zone >= 0) s = s.slice(0, zone);
  if (!/^[0-9a-fA-F:.]+$/.test(s) || !s.includes(":") || s.length > 45) return null;
  let tail: number[] = [];
  const lastColon = s.lastIndexOf(":");
  if (s.includes(".")) {
    const v4 = parseIpv4(s.slice(lastColon + 1));
    if (!v4 || s.slice(lastColon + 1).split(".").length !== 4) return null;
    tail = [(v4.bytes[0] << 8) | v4.bytes[1], (v4.bytes[2] << 8) | v4.bytes[3]];
    s = s.slice(0, lastColon + 1) + "0:0";
  }
  const dbl = s.split("::");
  if (dbl.length > 2) return null;
  const toGroups = (t: string): number[] | null => {
    if (t === "") return [];
    const g = t.split(":");
    if (g.some((x) => !/^[0-9a-fA-F]{1,4}$/.test(x))) return null;
    return g.map((x) => parseInt(x, 16));
  };
  const head = toGroups(dbl[0]);
  const rest = dbl.length === 2 ? toGroups(dbl[1]) : [];
  if (!head || !rest) return null;
  let groups: number[];
  if (dbl.length === 2) {
    const fill = 8 - head.length - rest.length;
    if (fill < 1) return null;
    groups = [...head, ...Array<number>(fill).fill(0), ...rest];
  } else {
    groups = head;
    if (groups.length !== 8) return null;
  }
  if (tail.length) {
    groups[6] = tail[0];
    groups[7] = tail[1];
  }
  const bytes = groups.flatMap((g) => [g >> 8, g & 255]);
  const mapped = bytes.slice(0, 10).every((b) => b === 0) && bytes[10] === 255 && bytes[11] === 255;
  const compat = bytes.slice(0, 12).every((b) => b === 0) && !(bytes[12] === 0 && bytes[13] === 0 && bytes[14] === 0 && bytes[15] <= 1);
  const nat64 = bytes[0] === 0 && bytes[1] === 0x64 && bytes[2] === 0xff && bytes[3] === 0x9b && bytes.slice(4, 12).every((b) => b === 0);
  const form: IpForm = mapped ? "ipv4-mapped" : compat ? "ipv4-compatible" : nat64 ? "nat64" : "ipv6";
  return { version: 6, bytes, form, canonical: groups.map((g) => g.toString(16)).join(":"), obfuscated: form !== "ipv6" };
}

/** Parses a host as IPv4 (any WHATWG form) or IPv6 (bracketed or not). */
export function parseIp(host: string): ParsedIp | null {
  const h = host.trim();
  if (h.startsWith("[") || h.includes(":")) return parseIpv6(h);
  return parseIpv4(h);
}

export interface IpClass {
  /** Stable category id. */
  id: string;
  label: string;
  private: boolean;
  loopback: boolean;
  linkLocal: boolean;
  reserved: boolean;
  multicast: boolean;
  /** Cloud metadata service address. */
  metadata: boolean;
  /** Not routable on the public internet (any of the above). */
  nonPublic: boolean;
  rfc: string;
}

const inV4 = (b: number[], a: number, bb: number | null, mask: number): boolean => {
  if (mask <= 8) return b[0] >> (8 - mask) === a >> (8 - mask);
  if (mask <= 16) return b[0] === a && bb !== null && b[1] >> (16 - mask) === bb >> (16 - mask);
  return false;
};

function classifyV4(b: number[]): IpClass {
  const base = { private: false, loopback: false, linkLocal: false, reserved: false, multicast: false, metadata: false };
  const mk = (id: string, label: string, rfc: string, over: Partial<typeof base>): IpClass => {
    const c = { ...base, ...over };
    return { id, label, rfc, ...c, nonPublic: true };
  };
  if (b[0] === 0) return mk("this-network", "This network 0.0.0.0/8 (unspecified)", "RFC 1122", { reserved: true });
  if (b[0] === 10) return mk("private-10", "Private 10.0.0.0/8", "RFC 1918", { private: true });
  if (b[0] === 127) return mk("loopback", "Loopback 127.0.0.0/8", "RFC 1122", { loopback: true });
  if (b[0] === 169 && b[1] === 254) {
    const meta = b[2] === 169 && b[3] === 254;
    return mk("link-local", meta ? "Link-local 169.254.0.0/16 (cloud metadata address)" : "Link-local 169.254.0.0/16", "RFC 3927", {
      linkLocal: true,
      metadata: meta,
    });
  }
  if (b[0] === 172 && b[1] >= 16 && b[1] <= 31) return mk("private-172", "Private 172.16.0.0/12", "RFC 1918", { private: true });
  if (b[0] === 192 && b[1] === 168) return mk("private-192", "Private 192.168.0.0/16", "RFC 1918", { private: true });
  if (b[0] === 100 && b[1] >= 64 && b[1] <= 127)
    return mk("cgnat", "Shared address space 100.64.0.0/10 (carrier-grade NAT)", "RFC 6598", { private: true });
  if (b[0] === 192 && b[1] === 0 && b[2] === 0)
    return mk("ietf-protocol", "IETF protocol assignments 192.0.0.0/24", "RFC 6890", { reserved: true });
  if (b[0] === 192 && b[1] === 0 && b[2] === 2)
    return mk("documentation", "Documentation TEST-NET-1 192.0.2.0/24", "RFC 5737", { reserved: true });
  if (b[0] === 198 && b[1] === 51 && b[2] === 100)
    return mk("documentation", "Documentation TEST-NET-2 198.51.100.0/24", "RFC 5737", { reserved: true });
  if (b[0] === 203 && b[1] === 0 && b[2] === 113)
    return mk("documentation", "Documentation TEST-NET-3 203.0.113.0/24", "RFC 5737", { reserved: true });
  if (b[0] === 192 && b[1] === 88 && b[2] === 99)
    return mk("6to4-relay", "Deprecated 6to4 relay anycast 192.88.99.0/24", "RFC 7526", { reserved: true });
  if (b[0] === 198 && (b[1] === 18 || b[1] === 19)) return mk("benchmark", "Benchmarking 198.18.0.0/15", "RFC 2544", { reserved: true });
  if (inV4(b, 224, null, 4)) return mk("multicast", "Multicast 224.0.0.0/4", "RFC 5771", { multicast: true });
  if (b[0] >= 240) {
    const bc = b.every((x) => x === 255);
    return mk(
      bc ? "broadcast" : "reserved-240",
      bc ? "Limited broadcast 255.255.255.255" : "Reserved for future use 240.0.0.0/4",
      "RFC 1112",
      { reserved: true },
    );
  }
  return { id: "public", label: "Public (globally routable as far as these tables know)", rfc: "", ...base, nonPublic: false };
}

export function classifyIp(ip: ParsedIp): IpClass {
  if (ip.version === 4) return classifyV4(ip.bytes);
  const b = ip.bytes;
  if (ip.form === "ipv4-mapped")
    return { ...classifyV4(b.slice(12)), label: `IPv4-mapped ::ffff:0:0/96 -> ${classifyV4(b.slice(12)).label}`, rfc: "RFC 4291" };
  if (ip.form === "nat64")
    return { ...classifyV4(b.slice(12)), label: `NAT64 64:ff9b::/96 -> ${classifyV4(b.slice(12)).label}`, rfc: "RFC 6052" };
  const base = { private: false, loopback: false, linkLocal: false, reserved: false, multicast: false, metadata: false };
  const mk = (id: string, label: string, rfc: string, over: Partial<typeof base>): IpClass => ({
    id,
    label,
    rfc,
    ...base,
    ...over,
    nonPublic: true,
  });
  if (b.every((x) => x === 0)) return mk("unspecified", "Unspecified ::/128", "RFC 4291", { reserved: true });
  if (b.slice(0, 15).every((x) => x === 0) && b[15] === 1) return mk("loopback", "Loopback ::1/128", "RFC 4291", { loopback: true });
  if (ip.form === "ipv4-compatible")
    return { ...classifyV4(b.slice(12)), label: `IPv4-compatible (deprecated) -> ${classifyV4(b.slice(12)).label}`, rfc: "RFC 4291" };
  if ((b[0] & 0xfe) === 0xfc) return mk("unique-local", "Unique local fc00::/7", "RFC 4193", { private: true });
  if (b[0] === 0xfe && (b[1] & 0xc0) === 0x80) return mk("link-local", "Link-local fe80::/10", "RFC 4291", { linkLocal: true });
  if (b[0] === 0xfe && (b[1] & 0xc0) === 0xc0) return mk("site-local", "Deprecated site-local fec0::/10", "RFC 3879", { private: true });
  if (b[0] === 0xff) return mk("multicast", "Multicast ff00::/8", "RFC 4291", { multicast: true });
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0x0d && b[3] === 0xb8)
    return mk("documentation", "Documentation 2001:db8::/32", "RFC 3849", { reserved: true });
  if (b[0] === 0x20 && b[1] === 0x02) {
    const inner = classifyV4(b.slice(2, 6));
    return inner.nonPublic
      ? { ...inner, label: `6to4 2002::/16 -> ${inner.label}`, rfc: "RFC 3056" }
      : { ...inner, id: "6to4", label: "6to4 2002::/16", rfc: "RFC 3056", nonPublic: false };
  }
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0 && b[3] === 0) return mk("teredo", "Teredo 2001::/32", "RFC 4380", { reserved: true });
  if (b[0] === 0x01 && b[1] === 0 && b.slice(2, 8).every((x) => x === 0))
    return mk("discard", "Discard-only 100::/64", "RFC 6666", { reserved: true });
  return { id: "public", label: "Global unicast (public as far as these tables know)", rfc: "", ...base, nonPublic: false };
}

/** Names that normally resolve to loopback or internal networks. */
export function classifyName(host: string): { id: string; label: string } | null {
  const h = host.toLowerCase().replace(/\.$/, "");
  if (h === "localhost" || h.endsWith(".localhost")) return { id: "localhost-name", label: "localhost name (RFC 6761 loopback)" };
  if (h === "ip6-localhost" || h === "ip6-loopback") return { id: "localhost-name", label: "IPv6 loopback host alias" };
  if (/(^|\.)(localtest\.me|lvh\.me|vcap\.me|lacolhost\.com)$/.test(h))
    return { id: "loopback-dns", label: "public DNS name that resolves to 127.0.0.1" };
  if (/(^|\.)(nip\.io|sslip\.io|xip\.io|traefik\.me)$/.test(h))
    return { id: "wildcard-dns", label: "wildcard DNS that can embed any IP (check the embedded address)" };
  if (/\.(internal|local|lan|home|corp|intranet|private|home\.arpa|localdomain)$/.test(h))
    return { id: "internal-tld", label: "internal-only name suffix" };
  if (h === "metadata.google.internal" || h === "metadata") return { id: "metadata-name", label: "cloud metadata service host name" };
  if (!h.includes(".") && /^[a-z0-9-]+$/.test(h))
    return { id: "single-label", label: "single-label host (resolved through local search domains)" };
  return null;
}

/** IPv4 address embedded in wildcard DNS names such as 10.0.0.1.nip.io. */
export function embeddedIp(host: string): ParsedIp | null {
  const m = /(?:^|\.)(\d{1,3}(?:[.-]\d{1,3}){3})\.(?:nip\.io|sslip\.io|xip\.io|traefik\.me)$/i.exec(host);
  return m ? parseIpv4(m[1].replace(/-/g, ".")) : null;
}
