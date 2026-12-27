/* .dockerignore parsing and matching with the semantics of the Docker build context: patterns are relative to the context root, `*` and `?` do not cross `/`, `**` matches any number of directories, a leading `!` re-includes, and the last matching pattern wins. A pattern that matches a directory excludes everything below it (unless a later exception re-includes a path). */

export interface IgnoreRule {
  line: number;
  raw: string;
  pattern: string;
  negated: boolean;
  /** Compiled matcher for the cleaned pattern. */
  re: RegExp | null;
  error: string;
}

/** Cleans a pattern like Docker does: trim, drop a leading / and ./, collapse //, resolve . and .. . */
export function cleanPattern(p: string): string {
  const parts: string[] = [];
  for (const seg of p.replace(/^\/+/, "").split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return parts.join("/");
}

/** Glob to RegExp (Go filepath.Match flavour plus **). */
export function globToRegExp(pattern: string): RegExp {
  let re = "^";
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (c === "*") {
      if (pattern[i + 1] === "*") {
        let j = i + 2;
        while (pattern[j] === "*") j += 1;
        if (pattern[j] === "/") {
          re += "(?:.*/)?";
          i = j;
        } else {
          re += ".*";
          i = j - 1;
        }
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else if (c === "[") {
      const end = pattern.indexOf("]", i + 2);
      if (end < 0) throw new Error("unclosed [");
      let cls = pattern.slice(i + 1, end);
      if (cls.startsWith("^")) cls = `^${cls.slice(1)}`;
      re += `[${cls.replace(/\\/g, "\\\\").replace(/^\^/, "^")}]`;
      i = end;
    } else if (c === "\\") {
      if (i + 1 >= pattern.length) throw new Error("trailing backslash");
      re += pattern[i + 1].replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
      i += 1;
    } else re += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`${re}$`);
}

export function parseIgnore(text: string): IgnoreRule[] {
  const rules: IgnoreRule[] = [];
  text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .forEach((raw, idx) => {
      const t = raw.trim();
      if (t === "" || t.startsWith("#")) return;
      let negated = false;
      let p = t;
      let error = "";
      if (p.startsWith("!")) {
        negated = true;
        p = p.slice(1).trim();
      }
      const cleaned = cleanPattern(p);
      if (cleaned === "" && p !== "") error = "pattern cleans to an empty path";
      let re: RegExp | null = null;
      if (!error) {
        try {
          re = globToRegExp(cleaned);
        } catch (e) {
          error = (e as Error).message;
        }
      }
      if (p === "") error = "empty pattern after !";
      rules.push({ line: idx + 1, raw: t, pattern: cleaned, negated, re, error });
    });
  return rules;
}

/** True when the path (relative, forward slashes) is excluded from the build context. */
export function isIgnored(rules: readonly IgnoreRule[], path: string): { ignored: boolean; by: IgnoreRule | null } {
  const norm = cleanPattern(path);
  const segs = norm.split("/");
  let ignored = false;
  let by: IgnoreRule | null = null;
  for (const r of rules) {
    if (!r.re) continue;
    let hit = false;
    for (let k = 1; k <= segs.length && !hit; k += 1) hit = r.re.test(segs.slice(0, k).join("/"));
    if (hit) {
      ignored = !r.negated;
      by = r;
    }
  }
  return { ignored, by };
}
