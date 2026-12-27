/* robots.txt matching following RFC 9309: groups by product token, Allow and Disallow with * and $, longest match wins, Allow wins a tie.
 * Matching is an iterative wildcard algorithm (no regular expressions), so hostile patterns cannot cause catastrophic backtracking. */

export const MAX_ROBOTS_BYTES = 512 * 1024;

export interface Rule {
  type: "allow" | "disallow";
  pattern: string;
  line: number;
}
export interface Group {
  agents: string[];
  rules: Rule[];
  crawlDelay: number | null;
}
export interface Robots {
  groups: Group[];
  sitemaps: string[];
  truncated: boolean;
  ignoredLines: number;
}

const DIRECTIVE = /^\s*([A-Za-z-]+)\s*:\s*(.*)$/;

export function parseRobots(text: string): Robots {
  let truncated = false;
  let src = text.replace(/^\uFEFF/, "");
  const enc = new TextEncoder();
  if (src.length > MAX_ROBOTS_BYTES && enc.encode(src).length > MAX_ROBOTS_BYTES) {
    truncated = true;
    let n = 0;
    let end = 0;
    for (const ch of src) {
      n += enc.encode(ch).length;
      if (n > MAX_ROBOTS_BYTES) break;
      end += ch.length;
    }
    src = src.slice(0, end);
  }
  const groups: Group[] = [];
  const sitemaps: string[] = [];
  let cur: Group | null = null;
  let lastWasAgent = false;
  let ignored = 0;
  src.split(/\r\n|\r|\n/).forEach((raw, idx) => {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) return;
    const m = DIRECTIVE.exec(line);
    if (!m) {
      ignored += 1;
      return;
    }
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], rules: [], crawlDelay: null };
        groups.push(cur);
      }
      cur.agents.push(value.toLowerCase());
      lastWasAgent = true;
      return;
    }
    lastWasAgent = false;
    if (key === "sitemap") {
      sitemaps.push(value);
      return;
    }
    if (!cur) {
      ignored += 1;
      return;
    }
    if (key === "allow" || key === "disallow") cur.rules.push({ type: key, pattern: value, line: idx + 1 });
    else if (key === "crawl-delay" && /^\d+(\.\d+)?$/.test(value)) cur.crawlDelay = Number(value);
    else ignored += 1;
  });
  return { groups, sitemaps, truncated, ignoredLines: ignored };
}

/** Normalizes percent-encoding so equal octets compare equal: unreserved escapes are decoded, other escapes upper-cased, non-ASCII is UTF-8 encoded. */
export function normalizePath(p: string): string {
  let out = "";
  const bytes = new TextEncoder();
  for (let i = 0; i < p.length; i += 1) {
    const c = p[i];
    if (c === "%" && /^[0-9a-fA-F]{2}$/.test(p.slice(i + 1, i + 3))) {
      const v = parseInt(p.slice(i + 1, i + 3), 16);
      const ch = String.fromCharCode(v);
      out += /[A-Za-z0-9\-._~]/.test(ch) ? ch : `%${p.slice(i + 1, i + 3).toUpperCase()}`;
      i += 2;
    } else if (c.charCodeAt(0) > 127) {
      const cp = p.codePointAt(i)!;
      const s = String.fromCodePoint(cp);
      out += [...bytes.encode(s)].map((b) => `%${b.toString(16).toUpperCase().padStart(2, "0")}`).join("");
      if (cp > 0xffff) i += 1;
    } else out += c;
  }
  return out;
}

/** Does `pattern` (with * and a trailing $) match the start of `path`? Greedy wildcard matching with one backtrack point (linear per star). */
export function patternMatches(pattern: string, path: string): boolean {
  let pat = pattern;
  let anchored = false;
  if (pat.endsWith("$")) {
    anchored = true;
    pat = pat.slice(0, -1);
  }
  const parts = pat.split("*");
  // The first part must match at the very start; later parts are found left to right (leftmost match is always sufficient).
  if (!path.startsWith(parts[0])) return false;
  let pos = parts[0].length;
  if (parts.length === 1) return anchored ? pos === path.length : true;
  for (let i = 1; i < parts.length - 1; i += 1) {
    const at = path.indexOf(parts[i], pos);
    if (at < 0) return false;
    pos = at + parts[i].length;
  }
  const last = parts[parts.length - 1];
  if (!anchored) return path.indexOf(last, pos) >= 0;
  return path.length - pos >= last.length && path.endsWith(last);
}

/** Product token of a crawler name such as `Googlebot/2.1 (+http://www.google.com/bot.html)`. */
export const productToken = (ua: string): string => (/^[A-Za-z_-]+/.exec(ua.trim())?.[0] ?? "").toLowerCase();

export function groupFor(r: Robots, agent: string): { rules: Rule[]; crawlDelay: number | null; matched: string } {
  const token = productToken(agent);
  const pick = (name: string) => r.groups.filter((g) => g.agents.includes(name));
  let gs = token && token !== "*" ? pick(token) : [];
  let matched = token;
  if (gs.length === 0) {
    gs = pick("*");
    matched = "*";
  }
  return {
    rules: gs.flatMap((g) => g.rules),
    crawlDelay: gs.find((g) => g.crawlDelay !== null)?.crawlDelay ?? null,
    matched: gs.length ? matched : "(no group: everything allowed)",
  };
}

export interface Verdict {
  allowed: boolean;
  rule: Rule | null;
  group: string;
  crawlDelay: number | null;
}

/** `pathAndQuery` is the request target such as `/a/b?x=1`. */
export function check(r: Robots, agent: string, pathAndQuery: string): Verdict {
  const g = groupFor(r, agent === "*" ? "" : agent);
  const target = normalizePath(pathAndQuery || "/");
  if (target === "/robots.txt") return { allowed: true, rule: null, group: g.matched, crawlDelay: g.crawlDelay };
  let best: Rule | null = null;
  let bestLen = -1;
  for (const rule of g.rules) {
    if (rule.pattern === "") continue;
    const pat = normalizePath(rule.pattern);
    if (pat.length > 4000 || !patternMatches(pat, target)) continue;
    const len = pat.length;
    if (len > bestLen || (len === bestLen && rule.type === "allow" && best?.type === "disallow")) {
      best = rule;
      bestLen = len;
    }
  }
  return { allowed: best === null || best.type === "allow", rule: best, group: g.matched, crawlDelay: g.crawlDelay };
}
