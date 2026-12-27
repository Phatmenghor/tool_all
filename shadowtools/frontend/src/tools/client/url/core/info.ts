/* URL component extraction shared by the parsing, validation and formatting tools: WHATWG view, RFC 3986 view, public suffix lookup
 * (tldts, loaded lazily) and IDN host conversion (Punycode from the Encoding family). */
import { cpsToString, punycodeDecode, punycodeEncode } from "../../encoding/tools/punycode";
import { MASK, parseLoose, parseWhatwg, withScheme } from "./url-common";
import { DEFAULT_PORTS, isIPv4, isIPv6, parseUri, pctDecode } from "./rfc3986";

export type Engine = "whatwg" | "rfc3986";

export interface Comps {
  /** Text that was actually parsed (the scheme may have been added). */
  parsed: string;
  engine: Engine;
  scheme: string;
  username: string;
  password: string;
  userinfo: string;
  /** Host with the port as written. */
  host: string;
  /** Host without port; IPv6 keeps its brackets. */
  hostname: string;
  /** Port as written in the text ("" when absent). */
  port: string;
  /** Explicit port or the default port of the scheme ("" when unknown). */
  effectivePort: string;
  origin: string;
  authority: string;
  path: string;
  query: string;
  fragment: string;
  hasQuery: boolean;
  hasFragment: boolean;
  /** Last path segment when the path does not end with a slash. */
  filename: string;
  extension: string;
  directory: string;
  href: string;
}

const lastSegment = (path: string): { dir: string; file: string } => {
  const i = path.lastIndexOf("/");
  const file = i < 0 ? path : path.slice(i + 1);
  return { dir: i < 0 ? "" : path.slice(0, i + 1), file };
};

/** Splits a file name into stem and extension ("archive.tar.gz" gives "gz"; ".htaccess" and "name." have none). */
export function extensionOf(file: string): string {
  const i = file.lastIndexOf(".");
  return i <= 0 || i === file.length - 1 ? "" : file.slice(i + 1);
}

/** Components of one URL line, or null when the chosen engine rejects it. `reveal` false masks the password. */
export function components(raw: string, engine: Engine = "whatwg", assume = true, reveal = false): Comps | null {
  const text = raw.trim();
  let parsed = text;
  let u: URL | null = null;
  if (engine === "whatwg") {
    u = assume ? parseLoose(text) : parseWhatwg(text);
    if (!u) return null;
    parsed = assume ? withScheme(text) : text;
  } else if (text === "") return null;
  const p = parseUri(parsed);
  const scheme = engine === "whatwg" ? (u as URL).protocol.slice(0, -1) : (p.scheme ?? "").toLowerCase();
  const hostname = engine === "whatwg" ? (u as URL).hostname : (p.host ?? "");
  const port = p.port ?? "";
  const rawPass =
    engine === "whatwg"
      ? decodeSafe((u as URL).password)
      : decodeSafe(p.userinfo?.includes(":") ? p.userinfo.slice(p.userinfo.indexOf(":") + 1) : "");
  const username = engine === "whatwg" ? decodeSafe((u as URL).username) : decodeSafe(p.userinfo?.split(":")[0] ?? "");
  const password = reveal || rawPass === "" ? rawPass : MASK;
  const path = engine === "whatwg" ? (u as URL).pathname : p.path;
  const { dir, file } = lastSegment(path);
  const effective = port !== "" ? String(Number(port)) : (DEFAULT_PORTS[scheme] ?? "");
  const authority =
    engine === "whatwg" ? ((u as URL).host === "" ? "" : `${hostname}${port !== "" ? `:${port}` : ""}`) : (p.authority ?? "");
  const origin = (() => {
    if (engine === "whatwg") return (u as URL).origin === "null" ? "null" : (u as URL).origin;
    return p.host !== undefined && scheme
      ? `${scheme}://${hostname}${port !== "" && DEFAULT_PORTS[scheme] !== port ? `:${port}` : ""}`
      : "null";
  })();
  const query = engine === "whatwg" ? (u as URL).search.replace(/^\?/, "") : (p.query ?? "");
  const fragment = engine === "whatwg" ? (u as URL).hash.replace(/^#/, "") : (p.fragment ?? "");
  return {
    parsed,
    engine,
    scheme,
    username,
    password,
    userinfo:
      p.userinfo === undefined ? "" : reveal ? p.userinfo : p.userinfo.includes(":") ? `${p.userinfo.split(":")[0]}:${MASK}` : p.userinfo,
    host: hostname === "" ? "" : `${hostname}${port !== "" ? `:${port}` : ""}`,
    hostname,
    port,
    effectivePort: effective,
    origin,
    authority: reveal || engine === "whatwg" ? authority : authority.replace(/:[^:@]*@/, `:${MASK}@`),
    path,
    query,
    fragment,
    hasQuery: engine === "whatwg" ? (u as URL).href.includes("?") : p.query !== undefined,
    hasFragment: engine === "whatwg" ? (u as URL).href.includes("#") : p.fragment !== undefined,
    filename: file,
    extension: extensionOf(file),
    directory: dir,
    href: engine === "whatwg" ? (u as URL).href : parsed,
  };
}

const decodeSafe = (s: string): string => pctDecode(s).text;

// ------------------------------------------------------------------------------------------------- hosts
export type HostKind = "domain" | "ipv4" | "ipv6" | "empty" | "opaque";

export function hostKind(hostname: string): HostKind {
  if (hostname === "") return "empty";
  if (hostname.startsWith("[") && hostname.endsWith("]")) return isIPv6(hostname.slice(1, -1)) ? "ipv6" : "opaque";
  if (isIPv4(hostname)) return "ipv4";
  return "domain";
}

export interface Psl {
  domain: string;
  subdomain: string;
  publicSuffix: string;
  /** Registrable label (the domain without its public suffix). */
  label: string;
  isIcann: boolean;
  isPrivate: boolean;
  isIp: boolean;
}

/** Public suffix list lookup through tldts (lazy loaded; one dynamic import). `priv` also honours the PRIVATE section (github.io and so on). */
export async function psl(hostname: string, priv = false): Promise<Psl> {
  const t = await import("tldts");
  const h = hostname.replace(/^\[|\]$/g, "");
  const r = t.parse(h, { allowPrivateDomains: priv });
  return {
    domain: r.domain ?? "",
    subdomain: r.subdomain ?? "",
    publicSuffix: r.publicSuffix ?? "",
    label: r.domainWithoutSuffix ?? "",
    isIcann: r.isIcann === true,
    isPrivate: r.isPrivate === true,
    isIp: r.isIp === true,
  };
}

// ------------------------------------------------------------------------------------------------- IDN
const DOTS = /[.\u3002\uff0e\uff61]/;

/** Converts one domain to its ASCII (xn--) form label by label; throws a plain Error with a short message on invalid input. */
export function toAsciiHost(host: string): string {
  const labels = host.normalize("NFC").split(DOTS);
  return labels
    .map((l) => {
      const lower = l.toLowerCase().normalize("NFC");
      if (!/[^\x00-\x7f]/.test(lower)) return lower;
      return `xn--${punycodeEncode(Array.from(lower, (c) => c.codePointAt(0) as number))}`;
    })
    .join(".");
}

/** Converts one domain to Unicode, decoding every xn-- label. Labels that fail to decode stay as they are. */
export function toUnicodeHost(host: string): string {
  return host
    .split(".")
    .map((l) => {
      if (!/^xn--/i.test(l)) return l;
      try {
        return cpsToString(punycodeDecode(l.slice(4)));
      } catch {
        return l;
      }
    })
    .join(".");
}
