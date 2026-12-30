/* Public suffix lookups over tldts (lazy loaded). The embedded list is a snapshot shipped with the library version in package.json:
 * it can lag behind publicsuffix.org and says nothing about whether a domain is registered. */

export interface HostInfo {
  hostname: string;
  isIp: boolean;
  /** Public suffix (effective TLD), for example `co.uk`. */
  publicSuffix: string | null;
  /** Registrable domain (eTLD+1), for example `example.co.uk`. */
  domain: string | null;
  subdomain: string;
  /** Last label, for example `uk`. */
  tld: string;
  isIcann: boolean;
  isPrivate: boolean;
  /** True when the suffix matched an explicit rule (otherwise the default `*` rule applied). */
  knownSuffix: boolean;
}

type Tldts = typeof import("tldts");
let lib: Promise<Tldts> | null = null;
const load = (): Promise<Tldts> => (lib ??= import("tldts"));

export async function hostInfo(host: string, allowPrivate = false): Promise<HostInfo> {
  const { parse } = await load();
  const h = host
    .trim()
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "")
    .toLowerCase();
  const r = parse(h, { allowPrivateDomains: allowPrivate, validateHostname: false });
  const labels = h.split(".");
  return {
    hostname: r.hostname ?? h,
    isIp: r.isIp === true,
    publicSuffix: r.publicSuffix,
    domain: r.domain,
    subdomain: r.subdomain ?? "",
    tld: labels[labels.length - 1] ?? "",
    isIcann: r.isIcann === true,
    isPrivate: r.isPrivate === true,
    knownSuffix: r.isIcann === true || r.isPrivate === true,
  };
}
