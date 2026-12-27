/* A documented subset of the WHATWG URL Pattern: ":name", "*", "(regex)" and a trailing "?" in the host, protocol, search and hash, full path syntax in the pathname. */
import { assertSafeRegex, compilePath, matchPath, type Compiled } from "./c-pattern";
import { invalid } from "./c-kit";

export interface PatternParts {
  protocol: string;
  hostname: string;
  port: string;
  pathname: string;
  search: string;
  hash: string;
  /** True when the pattern had no scheme: it only constrains the path and matches any origin. */
  pathOnly: boolean;
}

export function parsePatternString(s: string): PatternParts {
  const pat = s.trim();
  if (!pat) invalid("empty pattern");
  if (pat.length > 2000) invalid("pattern too long");
  const m = /^([^/:?#]+):\/\/([^/?#]*)([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/.exec(pat);
  if (!m) {
    const p = /^([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/.exec(pat)!;
    return { protocol: "*", hostname: "*", port: "*", pathname: p[1] || "/", search: p[2] ?? "*", hash: p[3] ?? "*", pathOnly: true };
  }
  const auth = /^(.*?)(?::(\d+|\*))?$/.exec(m[2])!;
  return {
    protocol: m[1],
    hostname: auth[1] || "*",
    port: auth[2] ?? "",
    pathname: m[3] || "/",
    search: m[4] ?? "",
    hash: m[5] ?? "",
    pathOnly: false,
  };
}

interface Comp {
  re: RegExp;
  names: string[];
}

function compileComp(src: string, delim: string): Comp {
  const names: string[] = [];
  let re = "^";
  let i = 0;
  const any = delim ? `[^${delim}]+?` : ".+?";
  while (i < src.length) {
    const c = src[i];
    const nm = /^:([A-Za-z_]\w*)/.exec(src.slice(i));
    if (nm) {
      i += nm[0].length;
      let body = any;
      if (src[i] === "(") {
        const end = src.indexOf(")", i);
        if (end < 0) invalid("unclosed (");
        body = src.slice(i + 1, end);
        assertSafeRegex(body);
        i = end + 1;
      }
      names.push(nm[1]);
      re += `(${body})`;
      if (src[i] === "?") {
        re += "?";
        i += 1;
      }
    } else if (c === "*") {
      names.push(String(names.length));
      re += "(.*)";
      i += 1;
    } else if (c === "{" || c === "}") invalid("groups in braces are not supported by this subset");
    else {
      re += c.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
      i += 1;
    }
  }
  return { re: new RegExp(`${re}$`), names };
}

export interface UrlPattern {
  parts: PatternParts;
  comps: Record<"protocol" | "hostname" | "port" | "search" | "hash", Comp>;
  path: Compiled;
}

export function compileUrlPattern(s: string): UrlPattern {
  const parts = parsePatternString(s);
  return {
    parts,
    comps: {
      protocol: compileComp(parts.protocol, ""),
      hostname: compileComp(parts.hostname.toLowerCase(), "."),
      port: compileComp(parts.port, ""),
      search: compileComp(parts.search, ""),
      hash: compileComp(parts.hash, ""),
    },
    path: compilePath(parts.pathname),
  };
}

export interface UrlMatch {
  matched: boolean;
  failedComponent: string | null;
  groups: Record<string, Record<string, string>>;
}

export function matchUrlPattern(p: UrlPattern, input: string): UrlMatch {
  let u: URL;
  try {
    u = new URL(input);
  } catch {
    return { matched: false, failedComponent: "url", groups: {} };
  }
  const groups: UrlMatch["groups"] = {};
  const values: Record<string, string> = {
    protocol: u.protocol.replace(/:$/, ""),
    hostname: u.hostname,
    port: u.port,
    search: u.search.replace(/^\?/, ""),
    hash: u.hash.replace(/^#/, ""),
  };
  for (const key of ["protocol", "hostname", "port", "search", "hash"] as const) {
    const c = p.comps[key];
    const m = c.re.exec(values[key]);
    if (!m) return { matched: false, failedComponent: key, groups };
    if (c.names.length) groups[key] = Object.fromEntries(c.names.map((n, i) => [n, m[i + 1] ?? ""]));
  }
  const pm = matchPath(p.path, u.pathname);
  if (!pm) return { matched: false, failedComponent: "pathname", groups };
  groups.pathname = pm;
  return { matched: true, failedComponent: null, groups };
}
