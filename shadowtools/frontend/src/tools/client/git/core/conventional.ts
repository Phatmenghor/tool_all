/* Conventional Commits 1.0.0 parser and validator, plus the helpers for subject line checks and message formatting. */

export interface Footer {
  token: string;
  value: string;
  sep: ":" | " #";
}

export interface ConventionalCommit {
  type: string;
  scope: string;
  breakingMark: boolean;
  description: string;
  body: string;
  footers: Footer[];
  breaking: boolean;
  breakingText: string;
  header: string;
}

export interface ParseResult {
  commit: ConventionalCommit | null;
  problems: string[];
}

export const DEFAULT_TYPES = ["feat", "fix", "docs", "style", "refactor", "perf", "test", "build", "ci", "chore", "revert"] as const;

const HEADER = /^([A-Za-z][A-Za-z0-9_-]*)(?:\(([^()\r\n]*)\))?(!)?: (.*)$/;
const FOOTER = /^(BREAKING[ -]CHANGE|[A-Za-z][A-Za-z0-9-]*)(?:: | #)(.*)$/;

/** Splits a message into the header, body and footer paragraphs the way the specification describes. */
export function parseConventional(message: string): ParseResult {
  const problems: string[] = [];
  const text = message.replace(/\r\n?/g, "\n").replace(/^\s*\n/, "");
  const lines = text.replace(/\n+$/, "").split("\n");
  const header = lines[0] ?? "";
  const m = HEADER.exec(header);
  if (!m) {
    if (/^[A-Za-z][A-Za-z0-9_-]*(\([^)]*\))?!?:\S/.test(header)) problems.push("A space is required after the colon.");
    else if (/^[A-Za-z][A-Za-z0-9_-]*(\([^)]*\))?!?\s+:/.test(header)) problems.push("No space is allowed before the colon.");
    else problems.push("The first line must look like type(scope)!: description.");
    return { commit: null, problems };
  }
  const rest = lines.slice(1);
  if (rest.length && rest[0] !== "") problems.push("Leave one blank line between the description and the body.");
  // Footers: the last paragraph when every line (with continuations) starts a footer token.
  const paras: string[][] = [];
  let cur: string[] = [];
  for (const l of rest) {
    if (l === "") {
      if (cur.length) paras.push(cur);
      cur = [];
    } else cur.push(l);
  }
  if (cur.length) paras.push(cur);
  const footers: Footer[] = [];
  let bodyParas = paras;
  const last = paras[paras.length - 1];
  if (last && FOOTER.test(last[0])) {
    const parsed: Footer[] = [];
    for (const l of last) {
      const fm = FOOTER.exec(l);
      if (fm) {
        parsed.push({ token: fm[1], value: fm[2], sep: l.startsWith(`${fm[1]}: `) ? ":" : " #" });
      } else if (parsed.length) parsed[parsed.length - 1].value += `\n${l}`;
    }
    footers.push(...parsed);
    bodyParas = paras.slice(0, -1);
  }
  const bc = footers.find((f) => f.token === "BREAKING CHANGE" || f.token === "BREAKING-CHANGE");
  const commit: ConventionalCommit = {
    type: m[1],
    scope: m[2] ?? "",
    breakingMark: Boolean(m[3]),
    description: m[4],
    body: bodyParas.map((p) => p.join("\n")).join("\n\n"),
    footers,
    breaking: Boolean(m[3]) || Boolean(bc),
    breakingText: bc ? bc.value : "",
    header,
  };
  if (m[2] === "") problems.push("The scope in parentheses is empty.");
  if (!m[4].trim()) problems.push("The description is empty.");
  return { commit, problems };
}

export interface Rules {
  types?: readonly string[];
  maxHeader?: number;
  scopeRequired?: boolean;
  scopes?: readonly string[];
  lowerCaseType?: boolean;
  noTrailingPeriod?: boolean;
  imperative?: boolean;
  maxBodyLine?: number;
}

const PAST =
  /^(added|fixed|updated|removed|changed|implemented|created|deleted|improved|refactored|renamed|moved|merged|resolved|adds|fixes|updates|removes|changes|implements|creates|deletes|improves|refactors|renames|moves)\b/i;
export const looksNotImperative = (s: string): boolean =>
  PAST.test(s.trim()) || (/^\w+ing\b/i.test(s.trim()) && /^(adding|fixing|updating|removing|changing)\b/i.test(s.trim()));

/** Validates a message against Conventional Commits plus the configurable rules; returns problems (empty when fine). */
export function validateConventional(message: string, rules: Rules = {}): string[] {
  const { commit, problems } = parseConventional(message);
  const out = [...problems];
  if (!commit) return out;
  const types = rules.types ?? DEFAULT_TYPES;
  if (!types.includes(commit.type)) out.push(`The type "${commit.type}" is not in the allowed list (${types.join(", ")}).`);
  if ((rules.lowerCaseType ?? true) && commit.type !== commit.type.toLowerCase()) out.push("The type should be lower case.");
  const max = rules.maxHeader ?? 72;
  if (commit.header.length > max) out.push(`The first line is ${commit.header.length} characters; the limit is ${max}.`);
  if (rules.scopeRequired && !commit.scope) out.push("A scope is required.");
  if (rules.scopes && commit.scope && !rules.scopes.includes(commit.scope))
    out.push(`The scope "${commit.scope}" is not in the allowed list (${rules.scopes.join(", ")}).`);
  if ((rules.noTrailingPeriod ?? true) && commit.description.trimEnd().endsWith("."))
    out.push("The description should not end with a period.");
  if (rules.imperative && looksNotImperative(commit.description)) out.push("Use the imperative mood (add, fix), not past or -ing forms.");
  if (rules.maxBodyLine) {
    const long = commit.body.split("\n").findIndex((l) => l.length > (rules.maxBodyLine ?? 0));
    if (long >= 0) out.push(`Body line ${long + 1} is longer than ${rules.maxBodyLine} characters.`);
  }
  return out;
}

/** Builds a message from its parts; the output parses back to the same parts. */
export function buildConventional(p: {
  type: string;
  scope?: string;
  breaking?: boolean;
  description: string;
  body?: string;
  breakingText?: string;
  footers?: readonly Footer[];
}): string {
  const head = `${p.type}${p.scope ? `(${p.scope})` : ""}${p.breaking ? "!" : ""}: ${p.description}`;
  const parts = [head];
  if (p.body?.trim()) parts.push(p.body.trim());
  const foot: string[] = [];
  if (p.breakingText?.trim()) foot.push(`BREAKING CHANGE: ${p.breakingText.trim()}`);
  for (const f of p.footers ?? []) foot.push(`${f.token}${f.sep === ":" ? ": " : " #"}${f.value}`);
  if (foot.length) parts.push(foot.join("\n"));
  return parts.join("\n\n");
}

/** Maps a type to the semantic version bump it implies. */
export const bumpOf = (c: ConventionalCommit): "major" | "minor" | "patch" | "none" =>
  c.breaking ? "major" : c.type === "feat" ? "minor" : c.type === "fix" || c.type === "perf" ? "patch" : "none";
