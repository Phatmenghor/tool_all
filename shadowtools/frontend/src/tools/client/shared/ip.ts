/* Port of the parts of Python's `ipaddress` the tools use: parsing, formatting (RFC 5952 compression), network membership
 * and the CPython 3.13 is_private / is_global / is_multicast tables. Addresses are BigInts so IPv6 is exact. */

export type Version = 4 | 6;

/** Network as (version, address, prefix). */
type Net = [Version, bigint, number];

function net(v: Version, text: string): Net {
  const [a, p] = text.split("/");
  return [v, v === 4 ? parseV4(a)! : parseV6(a)!, Number(p)];
}

const bits = (v: Version) => (v === 4 ? 32 : 128);
export const inNet = (v: Version, a: bigint, n: Net) => {
  if (n[0] !== v) return false;
  const shift = BigInt(bits(v) - n[2]);
  return a >> shift === n[1] >> shift;
};

// ------------------------------------------------------------------------------------------------- IPv4
export function parseV4(s: string): bigint | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  let n = 0n;
  for (let i = 1; i <= 4; i++) {
    const part = m[i];
    if (part.length > 1 && part.startsWith("0")) return null;
    const v = Number(part);
    if (v > 255) return null;
    n = (n << 8n) | BigInt(v);
  }
  return n;
}

export const formatV4 = (n: bigint) => [24n, 16n, 8n, 0n].map((s) => String((n >> s) & 255n)).join(".");

const V4_PRIVATE = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.0.170/31",
  "192.0.2.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "240.0.0.0/4",
  "255.255.255.255/32",
].map((t) => net(4, t));
const V4_EXCEPTIONS = ["192.0.0.9/32", "192.0.0.10/32"].map((t) => net(4, t));
const V4_SHARED = net(4, "100.64.0.0/10");

// ------------------------------------------------------------------------------------------------- IPv6
export function parseV6(s: string): bigint | null {
  let text = s.toLowerCase();
  if (!text || text.length > 45) return null;
  let tail: bigint[] = [];
  const v4 = /(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(text);
  if (v4 && text.includes(":")) {
    const n = parseV4(v4[1]);
    if (n === null) return null;
    tail = [n >> 16n, n & 0xffffn];
    text = text.slice(0, -v4[1].length) + "0:0";
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const grp = (h: string) => (h ? h.split(":") : []);
  const head = grp(halves[0]);
  const rest = halves.length === 2 ? grp(halves[1]) : [];
  const total = head.length + rest.length;
  if (halves.length === 1 ? total !== 8 : total > 7) return null;
  const all = [...head, ...Array(8 - total).fill("0"), ...rest];
  let n = 0n;
  for (const g of all) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    n = (n << 16n) | BigInt(parseInt(g, 16));
  }
  if (tail.length) n = ((n >> 32n) << 32n) | (tail[0] << 16n) | tail[1];
  return n;
}

const hextets = (n: bigint) => Array.from({ length: 8 }, (_, i) => Number((n >> BigInt(112 - 16 * i)) & 0xffffn));

export const explodedV6 = (n: bigint) =>
  hextets(n)
    .map((h) => h.toString(16).padStart(4, "0"))
    .join(":");

/** Python `IPv6Address.compressed`: longest run (>1) of zero groups becomes "::" (first one on ties). */
export function compressedV6(n: bigint): string {
  const h = hextets(n).map((x) => x.toString(16));
  let best = -1;
  let bestLen = 0;
  let cur = -1;
  let curLen = 0;
  h.forEach((x, i) => {
    if (x === "0") {
      curLen += 1;
      if (cur === -1) cur = i;
      if (curLen > bestLen) [best, bestLen] = [cur, curLen];
    } else [cur, curLen] = [-1, 0];
  });
  if (bestLen > 1) {
    const end = best + bestLen;
    const left = h.slice(0, best);
    const right = h.slice(end);
    return `${left.join(":")}::${right.join(":")}`;
  }
  return h.join(":");
}

const V6_PRIVATE = [
  "::1/128",
  "::/128",
  "::ffff:0:0/96",
  "64:ff9b:1::/48",
  "100::/64",
  "2001::/23",
  "2001:db8::/32",
  "2002::/16",
  "3fff::/20",
  "fc00::/7",
  "fe80::/10",
].map((t) => net(6, t));
const V6_EXCEPTIONS = ["2001:1::1/128", "2001:1::2/128", "2001:3::/32", "2001:4:112::/48", "2001:20::/28", "2001:30::/28"].map((t) =>
  net(6, t),
);

/** IPv4-mapped (::ffff:a.b.c.d) inner address, or null. */
export const ipv4Mapped = (n: bigint) => (n >> 32n === 0xffffn ? n & 0xffffffffn : null);

export function isPrivate(v: Version, a: bigint): boolean {
  if (v === 6) {
    const m = ipv4Mapped(a);
    if (m !== null) return isPrivate(4, m);
  }
  const [priv, exc] = v === 4 ? [V4_PRIVATE, V4_EXCEPTIONS] : [V6_PRIVATE, V6_EXCEPTIONS];
  return priv.some((n) => inNet(v, a, n)) && exc.every((n) => !inNet(v, a, n));
}

export function isGlobal(v: Version, a: bigint): boolean {
  if (v === 4) return !inNet(4, a, V4_SHARED) && !isPrivate(4, a);
  const m = ipv4Mapped(a);
  if (m !== null) return isGlobal(4, m);
  return !isPrivate(6, a);
}

export const isMulticast = (v: Version, a: bigint) => (v === 4 ? inNet(4, a, net(4, "224.0.0.0/4")) : inNet(6, a, net(6, "ff00::/8")));
