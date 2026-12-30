/* One text-preserving URL transform used by every formatting tool. It works on the RFC 3986 component split (so relative references and
 * unusual schemes survive) and applies independent switches in a fixed order: credentials, scheme, host, port, path, query, fragment. */
import { toAsciiHost, toUnicodeHost } from "./info";
import {
  DEFAULT_PORTS,
  buildAuthority,
  decodeUnreservedEscapes,
  parseUri,
  recomposeUri,
  removeDotSegments,
  upperEscapes,
  type UriParts,
} from "./rfc3986";
import { queryDecode } from "./url-common";

export type Slash = "keep" | "add" | "remove";

export interface Norm {
  lowerScheme: boolean;
  lowerHost: boolean;
  /** Host spelling: keep as written, ASCII (xn--) or Unicode. */
  idn: "keep" | "ascii" | "unicode";
  removeDefaultPort: boolean;
  www: "keep" | "add" | "remove";
  /** http to https, https to http, or leave. */
  protocol: "keep" | "https" | "http";
  credentials: "keep" | "remove";
  decodeUnreserved: boolean;
  upperEscapes: boolean;
  dotSegments: boolean;
  dupSlashes: boolean;
  trailingSlash: Slash;
  /** When adding a trailing slash, skip last segments that look like files (have an extension). */
  skipFiles: boolean;
  /** Replace an empty path by "/" for hierarchical web schemes. */
  emptyPath: boolean;
  query: "keep" | "remove";
  sortQuery: boolean;
  removeEmpty: boolean;
  removeTracking: boolean;
  /** Extra names to drop (a trailing * matches a prefix). */
  removeNames: readonly string[];
  fragment: "keep" | "remove";
}

export const NORM_OFF: Norm = {
  lowerScheme: false,
  lowerHost: false,
  idn: "keep",
  removeDefaultPort: false,
  www: "keep",
  protocol: "keep",
  credentials: "keep",
  decodeUnreserved: false,
  upperEscapes: false,
  dotSegments: false,
  dupSlashes: false,
  trailingSlash: "keep",
  skipFiles: true,
  emptyPath: false,
  query: "keep",
  sortQuery: false,
  removeEmpty: false,
  removeTracking: false,
  removeNames: [],
  fragment: "keep",
};

/** RFC 3986 section 6.2.2 plus the scheme-based steps of 6.2.3. */
export const NORM_RFC: Norm = {
  ...NORM_OFF,
  lowerScheme: true,
  lowerHost: true,
  removeDefaultPort: true,
  decodeUnreserved: true,
  upperEscapes: true,
  dotSegments: true,
  emptyPath: true,
};

const TRACKING_EXACT = new Set([
  "fbclid",
  "gclid",
  "gclsrc",
  "dclid",
  "gbraid",
  "wbraid",
  "msclkid",
  "yclid",
  "twclid",
  "ttclid",
  "li_fat_id",
  "igshid",
  "igsh",
  "mc_cid",
  "mc_eid",
  "mkt_tok",
  "_hsenc",
  "_hsmi",
  "__hssc",
  "__hstc",
  "__hsfp",
  "hsctatracking",
  "vero_id",
  "vero_conv",
  "_ga",
  "_gl",
  "_ke",
  "oly_anon_id",
  "oly_enc_id",
  "s_cid",
  "scid",
  "spm",
  "trk",
  "trkinfo",
  "ref_src",
  "ref_url",
  "cmpid",
  "ncid",
  "ocid",
  "sr_share",
  "rb_clickid",
  "irclickid",
  "ranmid",
  "raneaid",
  "ransiteid",
  "epik",
  "wickedid",
  "cjevent",
  "pk_campaign",
  "pk_kwd",
  "pk_source",
  "pk_medium",
  "mtm_campaign",
  "mtm_kwd",
  "mtm_source",
  "mtm_medium",
]);
const TRACKING_PREFIX = ["utm_", "hsa_", "mtm_", "piwik_", "ga_", "pk_", "stm_", "_bta"];

/** True for well-known advertising and analytics click identifiers (name based, heuristic: a site may use the same name for real data). */
export function isTrackingParam(name: string): boolean {
  const n = name.toLowerCase();
  return TRACKING_EXACT.has(n) || TRACKING_PREFIX.some((p) => n.startsWith(p));
}

export const TRACKING_LIST: readonly string[] = [...TRACKING_EXACT].sort();

const nameMatches = (name: string, patterns: readonly string[]): boolean =>
  patterns.some((p) =>
    p.endsWith("*") ? name.toLowerCase().startsWith(p.slice(0, -1).toLowerCase()) : name.toLowerCase() === p.toLowerCase(),
  );

const WEB = new Set(["http", "https", "ftp", "ws", "wss"]);

/** Applies the switches to one URL string. `changes` lists what changed, in order. */
export function transform(raw: string, n: Norm): { url: string; changes: string[] } {
  const p: UriParts = parseUri(raw);
  const changes: string[] = [];
  const note = (c: string): void => {
    if (!changes.includes(c)) changes.push(c);
  };
  // credentials
  if (n.credentials === "remove" && p.userinfo !== undefined) {
    delete p.userinfo;
    note("removedCredentials");
  }
  // scheme
  if (p.scheme !== undefined) {
    if (n.lowerScheme && p.scheme !== p.scheme.toLowerCase()) {
      p.scheme = p.scheme.toLowerCase();
      note("lowercasedScheme");
    }
    const sl = p.scheme.toLowerCase();
    if (n.protocol === "https" && sl === "http") {
      p.scheme = "https";
      if (p.port === "80") delete p.port;
      note("upgradedToHttps");
    } else if (n.protocol === "http" && sl === "https") {
      p.scheme = "http";
      if (p.port === "443") delete p.port;
      note("downgradedToHttp");
    } else if (n.protocol === "https" && sl === "ws") {
      p.scheme = "wss";
      if (p.port === "80") delete p.port;
      note("upgradedToHttps");
    } else if (n.protocol === "http" && sl === "wss") {
      p.scheme = "ws";
      if (p.port === "443") delete p.port;
      note("downgradedToHttp");
    }
  }
  // host
  if (p.host !== undefined) {
    let h = p.host;
    if (n.decodeUnreserved && !h.startsWith("[")) h = decodeUnreservedEscapes(h);
    else if (n.upperEscapes) h = upperEscapes(h);
    if (n.lowerHost && h !== h.toLowerCase()) {
      h = h.toLowerCase();
      note("lowercasedHost");
    }
    if (n.idn !== "keep" && !h.startsWith("[")) {
      try {
        const next = n.idn === "ascii" ? toAsciiHost(h) : toUnicodeHost(h);
        if (next !== h) {
          h = next;
          note(n.idn === "ascii" ? "punycodedHost" : "unicodeHost");
        }
      } catch {
        /* an undecodable label stays as written */
      }
    }
    if (n.www === "remove" && /^www\./i.test(h) && h.split(".").length > 2) {
      h = h.slice(4);
      note("removedWww");
    } else if (n.www === "add" && !h.startsWith("[") && !/^www\./i.test(h) && !/^\d+(\.\d+){3}$/.test(h) && likelyApex(h)) {
      h = `www.${h}`;
      note("addedWww");
    }
    p.host = h;
  }
  // port
  if (n.removeDefaultPort && p.port !== undefined) {
    const sc = (p.scheme ?? "").toLowerCase();
    if (p.port === "" || (DEFAULT_PORTS[sc] !== undefined && /^\d+$/.test(p.port) && String(Number(p.port)) === DEFAULT_PORTS[sc])) {
      delete p.port;
      note("removedDefaultPort");
    }
  }
  // path
  let path = p.path;
  if (n.decodeUnreserved) path = decodeUnreservedEscapes(path);
  else if (n.upperEscapes) path = upperEscapes(path);
  if (path !== p.path) note("normalizedEscapes");
  if (n.dupSlashes) {
    const next = path.replace(/\/{2,}/g, "/");
    if (next !== path) {
      path = p.authority !== undefined && !path.startsWith("/") ? path : next;
      note("collapsedSlashes");
    }
  }
  if (n.dotSegments) {
    const next = removeDotSegments(path);
    if (next !== path) {
      path = next;
      note("resolvedDotSegments");
    }
  }
  const hierarchical = p.authority !== undefined;
  if (n.emptyPath && path === "" && hierarchical && WEB.has((p.scheme ?? "").toLowerCase())) {
    path = "/";
    note("addedRootPath");
  }
  if (n.trailingSlash === "remove" && path.length > 1 && path.endsWith("/")) {
    path = path.replace(/\/+$/, "") || "/";
    note("removedTrailingSlash");
  } else if (n.trailingSlash === "add" && path !== "" && !path.endsWith("/")) {
    const last = path.slice(path.lastIndexOf("/") + 1);
    if (!(n.skipFiles && /\.[A-Za-z0-9]{1,8}$/.test(last))) {
      path += "/";
      note("addedTrailingSlash");
    }
  } else if (n.trailingSlash === "add" && path === "" && hierarchical) {
    path = "/";
    note("addedTrailingSlash");
  }
  p.path = path;
  // query
  if (p.query !== undefined) {
    if (n.query === "remove") {
      delete p.query;
      note("removedQuery");
    } else {
      let segs = p.query.split("&");
      const before = segs.join("&");
      if (n.decodeUnreserved) segs = segs.map(decodeUnreservedEscapes);
      else if (n.upperEscapes) segs = segs.map(upperEscapes);
      const keyOf = (s: string): string => queryDecode(s.split("=")[0]);
      if (n.removeTracking || n.removeNames.length) {
        const kept = segs.filter((s) => {
          const k = keyOf(s);
          return !((n.removeTracking && isTrackingParam(k)) || (n.removeNames.length && nameMatches(k, n.removeNames)));
        });
        if (kept.length !== segs.length) note(n.removeTracking ? "removedTracking" : "removedParams");
        segs = kept;
      }
      if (n.removeEmpty) {
        const kept = segs.filter((s) => {
          if (s === "") return false;
          const eq = s.indexOf("=");
          return eq >= 0 && s.slice(eq + 1) !== "";
        });
        if (kept.length !== segs.length) note("removedEmptyParams");
        segs = kept;
      }
      if (n.sortQuery) {
        const sorted = segs
          .map((s, i) => ({ s, i, k: keyOf(s) }))
          .sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.i - b.i))
          .map((x) => x.s);
        if (sorted.join("&") !== segs.join("&")) note("sortedQuery");
        segs = sorted;
      }
      const joined = segs.join("&");
      if (joined !== before && !changes.some((c) => c.startsWith("removed") || c === "sortedQuery")) note("normalizedEscapes");
      if (joined === "" && p.query !== "") delete p.query;
      else p.query = joined;
    }
  }
  // fragment
  if (p.fragment !== undefined) {
    if (n.fragment === "remove") {
      delete p.fragment;
      note("removedFragment");
    } else if (n.decodeUnreserved) p.fragment = decodeUnreservedEscapes(p.fragment);
    else if (n.upperEscapes) p.fragment = upperEscapes(p.fragment);
  }
  if (p.authority !== undefined) p.authority = buildAuthority(p) ?? p.authority;
  return { url: recomposeUri(p), changes };
}

/** Heuristic: a host that looks like an apex domain (two labels, or three labels ending in a country second-level such as co.uk). */
function likelyApex(host: string): boolean {
  const labels = host.split(".");
  if (labels.length === 2) return true;
  return labels.length === 3 && /^(?:co|com|org|net|gov|edu|ac|or|ne|go)$/i.test(labels[1]) && labels[2].length === 2;
}
