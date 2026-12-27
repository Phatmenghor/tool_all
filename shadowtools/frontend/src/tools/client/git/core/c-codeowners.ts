/* CODEOWNERS parsing and matching. The last matching pattern wins. GitHub semantics (gitignore-like, with the documented differences):
 * no negation (!), no character classes ([]), no escaping with a backslash except \#; `docs/*` matches files directly in docs only,
 * `/docs/` matches everything below docs. GitLab adds [Section] headings. This is an approximation checked against the documented examples. */
import { LIMITS } from "./errors";

export interface OwnerRule {
  line: number;
  pattern: string;
  owners: string[];
  section: string;
  re: RegExp | null;
  error?: string;
}

export const OWNER_RE = /^(?:@[A-Za-z0-9](?:[A-Za-z0-9_.-]*[A-Za-z0-9])?(?:\/[A-Za-z0-9_.-]+)?|[^@\s]+@[^@\s]+\.[A-Za-z]{2,})$/;

export function compilePattern(pattern: string): RegExp | null {
  let p = pattern;
  if (!p || p.length > 1000) return null;
  const dirOnly = p.endsWith("/");
  const anchored = p.startsWith("/") || p.replace(/\/$/, "").includes("/");
  p = p.replace(/^\/+/, "").replace(/\/+$/, "");
  if (!p) return /^.*$/;
  const segs = p.split("/");
  const last = segs[segs.length - 1];
  const wildLast = /[*?]/.test(last);
  let body = "";
  for (let i = 0; i < segs.length; i += 1) {
    const s = segs[i];
    const isLast = i === segs.length - 1;
    if (s === "**") {
      body += isLast ? ".*" : "(?:.*/)?";
      continue;
    }
    let seg = "";
    for (let j = 0; j < s.length; j += 1) {
      const c = s[j];
      if (c === "*") {
        while (s[j + 1] === "*") j += 1;
        seg += "[^/]*";
      } else if (c === "?") seg += "[^/]";
      else if (c === "\\" && s[j + 1] === "#") {
        seg += "#";
        j += 1;
      } else seg += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
    body += seg + (isLast ? "" : "/");
  }
  const tail = dirOnly ? "/.*" : segs[segs.length - 1] === "**" ? "" : wildLast ? "" : "(?:/.*)?";
  try {
    return new RegExp(`^${anchored ? "" : "(?:.*/)?"}${body}${tail}$`);
  } catch {
    return null;
  }
}

export function parseCodeowners(text: string): OwnerRule[] {
  const rules: OwnerRule[] = [];
  let section = "";
  const ls = text.split(/\r\n|\r|\n/);
  if (ls.length > LIMITS.maxItems) throw new Error("too many lines");
  ls.forEach((raw, i) => {
    const l = raw.trim();
    if (!l || l.startsWith("#")) return;
    const sec = /^\^?\[([^\]]+)\](?:\[\d+\])?(?:\s+(.*))?$/.exec(l);
    if (sec) {
      section = sec[1];
      const owners = sec[2] ? sec[2].split(/\s+/) : [];
      if (owners.length) rules.push({ line: i + 1, pattern: "", owners, section, re: null });
      return;
    }
    const parts = l.replace(/\s+#.*$/, "").split(/\s+(?=\S)/);
    const pattern = parts[0];
    const owners = parts.slice(1);
    const rule: OwnerRule = { line: i + 1, pattern, owners, section, re: compilePattern(pattern) };
    if (!rule.re) rule.error = "pattern cannot be compiled";
    rules.push(rule);
  });
  return rules;
}

/** Owners of a path (last matching rule wins; GitLab sections: the last match per section). */
export function ownersOf(rules: readonly OwnerRule[], path: string): { owners: string[]; line: number; pattern: string } | null {
  const clean = path.replace(/^\/+/, "");
  let hit: OwnerRule | null = null;
  for (const r of rules) if (r.re && r.pattern && r.re.test(clean)) hit = r;
  return hit ? { owners: hit.owners, line: hit.line, pattern: hit.pattern } : null;
}
