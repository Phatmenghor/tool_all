/* Testing tools owned by the engine: location matching, rewrite rules and nginx regular expressions. All run offline. */
import { parse, findAll, type DirectiveNode } from "../parser";
import { ClientToolError, TextOut } from "../../shared/report";
import { textIn } from "../../shared/opts";
import { area, bool, defineTool, fail, lines, sel } from "./common";

/** Longest regex and test string the browser testers accept (a shared link or a paste must not be able to hang the tab). */
export const MAX_REGEX_CHARS = 1000;
export const MAX_SAMPLE_CHARS = 4096;

/**
 * Heuristic ReDoS guard: true for the classic catastrophic shapes, a quantified group that itself contains an unbounded
 * quantifier, e.g. `(a+)+`, `(.*)*` or `(\w+\s?)*`. Escapes and character classes are skipped.
 * JavaScript has no regex timeout and the engines run on the main thread, so such patterns are refused up front.
 */
export function looksCatastrophic(pattern: string): boolean {
  const stack: { unbounded: boolean }[] = [];
  const unboundedAt = (i: number) => pattern[i] === "+" || pattern[i] === "*" || /^\{\d+,\}/.test(pattern.slice(i));
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\") {
      i++;
    } else if (c === "[") {
      i++;
      if (pattern[i] === "^") i++;
      if (pattern[i] === "]") i++;
      while (i < pattern.length && pattern[i] !== "]") i += pattern[i] === "\\" ? 2 : 1;
    } else if (c === "(") {
      stack.push({ unbounded: false });
    } else if (c === ")") {
      const g = stack.pop();
      const next = pattern[i + 1];
      const quantified = next === "+" || next === "*" || (next === "{" && unboundedAt(i + 1));
      if (g && quantified && g.unbounded) return true;
      if (g && stack.length && (g.unbounded || quantified)) stack[stack.length - 1]!.unbounded = true;
    } else if ((c === "+" || c === "*" || (c === "{" && unboundedAt(i))) && stack.length) {
      stack[stack.length - 1]!.unbounded = true;
    }
  }
  return false;
}

/** nginx uses PCRE; translate the few syntax differences to JavaScript. */
export function compileNginxRegex(pattern: string, insensitive: boolean): RegExp {
  if (pattern.length > MAX_REGEX_CHARS)
    throw new ClientToolError("INVALID_OPTION", `The regular expression is longer than ${MAX_REGEX_CHARS} characters.`);
  if (looksCatastrophic(pattern))
    throw new ClientToolError(
      "INVALID_OPTION",
      `Refused "${pattern.slice(0, 60)}": a repeated group that contains its own repeat or alternatives can take exponential time to match (ReDoS). Rewrite it without nesting, for example (a+)+ becomes a+.`,
    );
  let p = pattern
    .replace(/\(\?P</g, "(?<")
    .replace(/\\A/g, "^")
    .replace(/\\[zZ]/g, "$");
  p = p.replace(/\(\?i\)/g, "");
  try {
    return new RegExp(p, insensitive || /\(\?i\)/.test(pattern) ? "i" : "");
  } catch (e) {
    throw new Error(`Invalid regular expression "${pattern}": ${(e as Error).message}`);
  }
}

/** The URI nginx matches against: query removed, %XX decoded, // merged. */
export function normalizeUri(uri: string, mergeSlashes = true): string {
  let u = uri.slice(0, MAX_SAMPLE_CHARS).split("?")[0].split("#")[0];
  try {
    u = decodeURIComponent(u);
  } catch {
    /* keep raw */
  }
  if (mergeSlashes) u = u.replace(/\/{2,}/g, "/");
  const out: string[] = [];
  for (const seg of u.split("/")) {
    if (seg === "..") out.pop();
    else if (seg !== ".") out.push(seg);
  }
  const r = out.join("/");
  return r.startsWith("/") ? r : "/" + r;
}

interface Loc {
  kind: "exact" | "prefix" | "prefix-stop" | "regex" | "regex-i" | "named";
  pattern: string;
  node: DirectiveNode;
  index: number;
}

export function collectLocations(src: string): Loc[] {
  const { nodes } = parse(src);
  const out: Loc[] = [];
  findAll(nodes, "location").forEach((d, index) => {
    const a = d.args.map((x) => x.value);
    if (!a.length) return;
    const mod = a.length > 1 ? a[0] : "";
    const pattern = a.length > 1 ? a[1] : a[0];
    let kind: Loc["kind"] = "prefix";
    if (mod === "=") kind = "exact";
    else if (mod === "^~") kind = "prefix-stop";
    else if (mod === "~") kind = "regex";
    else if (mod === "~*") kind = "regex-i";
    else if (pattern.startsWith("@")) kind = "named";
    out.push({ kind, pattern, node: d, index });
  });
  return out;
}

export interface MatchResult {
  uri: string;
  normalized: string;
  match: Loc | null;
  reason: string;
  steps: string[];
}

export function matchLocation(locs: Loc[], uri: string, mergeSlashes = true): MatchResult {
  const n = normalizeUri(uri, mergeSlashes);
  const steps: string[] = [`Normalized URI: ${n}`];
  const exact = locs.find((l) => l.kind === "exact" && l.pattern === n);
  if (exact) {
    steps.push(`1. Exact match: location = ${exact.pattern}`);
    return { uri, normalized: n, match: exact, reason: "exact match (=)", steps };
  }
  steps.push("1. No exact (=) location equals the URI.");
  let best: Loc | null = null;
  for (const l of locs)
    if ((l.kind === "prefix" || l.kind === "prefix-stop") && n.startsWith(l.pattern) && (!best || l.pattern.length > best.pattern.length))
      best = l;
  if (best) steps.push(`2. Longest matching prefix: ${best.kind === "prefix-stop" ? "^~ " : ""}${best.pattern}`);
  else steps.push("2. No prefix location matches.");
  if (best?.kind === "prefix-stop") {
    steps.push("3. The longest prefix has ^~, so regular expressions are skipped.");
    return { uri, normalized: n, match: best, reason: "longest prefix with ^~ (regexes skipped)", steps };
  }
  for (const l of locs) {
    if (l.kind !== "regex" && l.kind !== "regex-i") continue;
    let re: RegExp;
    try {
      re = compileNginxRegex(l.pattern, l.kind === "regex-i");
    } catch {
      steps.push(`3. Skipped invalid regex ${l.pattern}`);
      continue;
    }
    if (re.test(n)) {
      steps.push(`3. First matching regex in file order: location ${l.kind === "regex-i" ? "~*" : "~"} ${l.pattern}`);
      return { uri, normalized: n, match: l, reason: "first matching regular expression", steps };
    }
    steps.push(`3. Regex ${l.pattern} does not match.`);
  }
  if (best) {
    steps.push("4. No regex matched: the longest prefix is used.");
    return { uri, normalized: n, match: best, reason: "longest prefix (no regex matched)", steps };
  }
  steps.push("4. Nothing matches: nginx answers 404.");
  return { uri, normalized: n, match: null, reason: "no location matches", steps };
}

const describe = (l: Loc) =>
  `location ${l.kind === "exact" ? "= " : l.kind === "prefix-stop" ? "^~ " : l.kind === "regex" ? "~ " : l.kind === "regex-i" ? "~* " : ""}${l.pattern}`;

const SAMPLE_LOCS = `server {
    listen 80;
    server_name example.com;

    location = / { return 200 "home"; }
    location / { proxy_pass http://app; }
    location /static/ { root /var/www; }
    location ^~ /images/ { root /data; }
    location ~* \\.(png|jpe?g|gif)$ { expires 30d; }
    location ~ ^/api/v[0-9]+/ { proxy_pass http://api; }
    location /api/ { proxy_pass http://legacy; }
}`;

defineTool({
  slug: "nginx-location-matching-tester",
  name: "Location Matching Tester",
  group: "Testing & Diagnostics",
  inputLanguage: "nginx",
  outputLanguage: "text",
  basic: ["uris"],
  options: [
    area("config", "Server block (or only the location blocks)", SAMPLE_LOCS, { required: true, rows: 14 }),
    area("uris", "URIs to test (one per line)", "/\n/static/app.js\n/images/logo.png\n/photo.JPG\n/api/v2/users\n/api/users\n/missing", {
      required: true,
      rows: 6,
    }),
    bool("mergeSlashes", "merge_slashes on (nginx default)", true),
    bool("explain", "Show every step", true),
  ],
  examples: [{ label: "Precedence puzzle", options: { uris: "/images/a.png\n/static/a.png\n/index.php" } }],
  run(c) {
    const src = textIn(c.o, "config", true, 500_000, "a server block");
    const locs = collectLocations(src);
    if (!locs.length) fail("No location blocks found in the configuration.");
    const uris = lines(c.o.str("uris", ""));
    if (!uris.length) fail("Add at least one URI to test.");
    const out: string[] = [];
    let unmatched = 0;
    for (const u of uris.slice(0, 500)) {
      const r = matchLocation(locs, u, c.o.bool("mergeSlashes", true));
      if (!r.match) unmatched++;
      out.push(`${u}\n  -> ${r.match ? `${describe(r.match)}  (line ${r.match.node.line})` : "no match (404)"}\n  reason: ${r.reason}`);
      if (c.o.bool("explain", true)) out.push(...r.steps.map((s) => `     ${s}`));
      out.push("");
    }
    return new TextOut(out.join("\n"), "location-test.txt", "text/plain", { locations: locs.length, uris: uris.length, unmatched });
  },
});

// ------------------------------------------------------------------------------------------------ rewrite
interface RewriteRule {
  regex: string;
  replacement: string;
  flag: string;
  line: number;
}

/** Expand $1..$9 and $name in a replacement. */
function expand(rep: string, m: RegExpExecArray, uriVars: Record<string, string>): string {
  return rep.replace(/\$(\d)|\$\{(\w+)\}|\$(\w+)/g, (all, d, b, n) => {
    if (d !== undefined) return m[Number(d)] ?? "";
    const name = (b ?? n) as string;
    if (m.groups && name in m.groups) return m.groups[name] ?? "";
    return uriVars[name] ?? all;
  });
}

export function applyRewrites(
  rules: RewriteRule[],
  uri: string,
  vars: Record<string, string>,
): { result: string; status: number | null; steps: string[]; final: boolean } {
  let current = uri.split("?")[0];
  let args = uri.includes("?") ? uri.slice(uri.indexOf("?") + 1) : "";
  const steps: string[] = [];
  let cycles = 0;
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    let re: RegExp;
    try {
      re = compileNginxRegex(r.regex, false);
    } catch {
      steps.push(`line ${r.line}: invalid regex ${r.regex}`);
      continue;
    }
    const m = re.exec(current);
    if (!m) {
      steps.push(`line ${r.line}: rewrite ${r.regex} - no match on ${current}`);
      continue;
    }
    const isUrl = /^https?:\/\//.test(r.replacement);
    let next = expand(r.replacement, m, { ...vars, uri: current, args });
    const q = next.indexOf("?");
    if (q >= 0) {
      args = next.slice(q + 1) + (/\?$/.test(r.replacement) ? "" : args ? "&" + args : "");
      next = next.slice(0, q);
    } else if (!isUrl && !r.replacement.endsWith("?")) {
      /* the original query string is kept */
    }
    steps.push(`line ${r.line}: rewrite ${r.regex} -> ${next}${args ? "?" + args : ""}  [${r.flag || "continue"}]`);
    current = next;
    if (isUrl || r.flag === "redirect" || r.flag === "permanent")
      return { result: current + (args ? "?" + args : ""), status: r.flag === "permanent" ? 301 : 302, steps, final: true };
    if (r.flag === "last") {
      if (++cycles > 10) {
        steps.push("Rewrite cycle: nginx stops after 10 internal redirects and returns 500.");
        return { result: current, status: 500, steps, final: true };
      }
      i = -1; // restart rule search with the new URI (location re-match)
      continue;
    }
    if (r.flag === "break") return { result: current + (args ? "?" + args : ""), status: null, steps, final: true };
  }
  return { result: current + (args ? "?" + args : ""), status: null, steps, final: false };
}

defineTool({
  slug: "nginx-rewrite-rule-tester",
  name: "Rewrite Rule Tester",
  group: "Testing & Diagnostics",
  inputLanguage: "nginx",
  outputLanguage: "text",
  basic: ["uris"],
  options: [
    area(
      "config",
      "Rewrite rules (rewrite lines, or a location block)",
      "rewrite ^/old/(.*)$ /new/$1 permanent;\nrewrite ^/blog/([0-9]{4})/([0-9]{2})/(.*)$ /posts/$1-$2/$3 last;\nrewrite ^/download/(.*)$ /files/$1 break;",
      { required: true, rows: 8 },
    ),
    area("uris", "URIs to test (one per line)", "/old/page.html\n/blog/2024/05/hello\n/download/a.zip?x=1\n/other", {
      required: true,
      rows: 5,
    }),
    sel("host", "$host value", "example.com", [
      ["example.com", "example.com"],
      ["localhost", "localhost"],
    ]),
  ],
  run(c) {
    const src = textIn(c.o, "config", true, 200_000, "rewrite rules");
    const { nodes } = parse(src.includes("{") ? src : `server { ${src} }`);
    const rules: RewriteRule[] = findAll(nodes, "rewrite").map((d) => ({
      regex: d.args[0]?.value ?? "",
      replacement: d.args[1]?.value ?? "",
      flag: d.args[2]?.value ?? "",
      line: d.line,
    }));
    if (!rules.length) fail("No rewrite directives found.");
    const uris = lines(c.o.str("uris", ""));
    if (!uris.length) fail("Add at least one URI to test.");
    const vars = { host: c.o.str("host", "example.com") ?? "example.com", scheme: "https" };
    const out: string[] = [];
    let redirects = 0;
    for (const u of uris.slice(0, 500)) {
      const r = applyRewrites(rules, u, vars);
      if (r.status === 301 || r.status === 302) redirects++;
      out.push(
        u,
        `  -> ${r.result}${r.status ? `  (HTTP ${r.status}${r.status === 500 ? " rewrite cycle" : " redirect"})` : r.final ? "  (internal)" : ""}`,
        ...r.steps.map((s) => `     ${s}`),
        "",
      );
    }
    return new TextOut(out.join("\n"), "rewrite-test.txt", "text/plain", { rules: rules.length, uris: uris.length, redirects });
  },
});

// ------------------------------------------------------------------------------------------------ regex
defineTool({
  slug: "nginx-regex-tester",
  name: "Nginx Regex Tester",
  group: "Testing & Diagnostics",
  inputLanguage: "text",
  outputLanguage: "text",
  basic: ["pattern", "caseInsensitive"],
  options: [
    area("pattern", "Regular expression (as written after ~ or ~*)", "^/user/(?<id>[0-9]+)/(.*)$", { required: true, rows: 2 }),
    area("samples", "Test strings (one per line)", "/user/42/profile\n/user/abc/profile\n/USER/7/x", { required: true, rows: 6 }),
    bool("caseInsensitive", "Case insensitive (~* instead of ~)", false),
    bool("showUsage", "Show how to use the captures in nginx", true),
  ],
  run(c) {
    const pattern = (c.o.str("pattern", "") ?? "").trim();
    if (!pattern) fail("Enter a regular expression.");
    const re = compileNginxRegex(pattern, c.o.bool("caseInsensitive"));
    const samples = lines(c.o.str("samples", ""));
    if (!samples.length) fail("Add at least one test string.");
    const out: string[] = [`Pattern: ${c.o.bool("caseInsensitive") ? "~*" : "~"} ${pattern}`, ""];
    let matches = 0;
    for (const s0 of samples.slice(0, 1000)) {
      const s = s0.length > MAX_SAMPLE_CHARS ? s0.slice(0, MAX_SAMPLE_CHARS) : s0;
      const m = re.exec(s);
      if (!m) {
        out.push(`NO MATCH  ${s}`);
        continue;
      }
      matches++;
      out.push(`MATCH     ${s}`);
      for (let i = 1; i < m.length; i++) out.push(`  $${i} = ${m[i] === undefined ? "(unset)" : JSON.stringify(m[i])}`);
      for (const [k, v] of Object.entries(m.groups ?? {})) out.push(`  $${k} = ${JSON.stringify(v)}`);
    }
    if (c.o.bool("showUsage", true))
      out.push(
        "",
        "In nginx:",
        `  location ${c.o.bool("caseInsensitive") ? "~*" : "~"} ${/[\s{};]/.test(pattern) ? `"${pattern}"` : pattern} { ... }   # captures are $1, $2 and named ones as $name`,
        "  Quote the pattern when it contains { } ; or spaces.",
      );
    if (/\\d|\\w|\\s/.test(pattern) && !/\\\\/.test(pattern))
      out.push("  Note: \\d, \\w and \\s work in nginx (PCRE). [[:alpha:]] classes also work.");
    return new TextOut(out.join("\n"), "regex-test.txt", "text/plain", {
      matches,
      tested: samples.length,
      groups: re.exec("")?.length ?? 0,
    });
  },
});
