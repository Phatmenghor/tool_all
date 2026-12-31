/* Reference names, refspecs and revision helpers (rules of `git check-ref-format` and gitrevisions). Pure functions. */

export interface RefProblem {
  code: string;
  en: string;
}

export interface RefCheck {
  ok: boolean;
  problems: RefProblem[];
}

const BAD_CHARS = /[\u0000-\u0020\u007f~^:?*[\\]/;

/** Checks a full ref component path against git-check-ref-format. `branch` also applies the extra rules for branch names. */
export function checkRefName(name: string, opts: { branch?: boolean; allowOneLevel?: boolean; pattern?: boolean } = {}): RefCheck {
  const problems: RefProblem[] = [];
  const add = (code: string, en: string) => problems.push({ code, en });
  const oneLevel = opts.allowOneLevel ?? opts.branch ?? false;
  if (name === "") {
    add("empty", "The name is empty.");
    return { ok: false, problems };
  }
  if (name === "@") add("at", "The single character @ is not allowed.");
  if (opts.branch && name.startsWith("-")) add("dash", "A branch name must not start with a dash: Git would read it as an option.");
  if (opts.branch && name === "HEAD") add("head", "HEAD is reserved and cannot be a branch name.");
  if (name.includes("..")) add("dotdot", 'The sequence ".." is not allowed.');
  if (name.includes("@{")) add("atbrace", 'The sequence "@{" is not allowed.');
  if (name.includes("//")) add("doubleslash", 'Two consecutive slashes "//" are not allowed.');
  if (name.startsWith("/")) add("leadslash", "The name must not start with a slash.");
  if (name.endsWith("/")) add("trailslash", "The name must not end with a slash.");
  if (name.endsWith(".")) add("trailingdot", "The name must not end with a dot.");
  const bad = [...new Set(name.match(new RegExp(BAD_CHARS.source, "g")) ?? [])].filter((ch) => !(opts.pattern && ch === "*"));
  if (bad.length)
    add(
      "badchar",
      `Forbidden characters: ${bad.map((ch) => (ch.charCodeAt(0) < 33 ? `U+${ch.charCodeAt(0).toString(16).padStart(4, "0")}` : ch)).join(" ")}`,
    );
  if (opts.pattern && (name.match(/\*/g) ?? []).length > 1) add("stars", "A pattern may contain at most one asterisk.");
  for (const part of name.split("/")) {
    if (part === "") continue;
    if (part.startsWith(".")) add("leadingdot", `The component "${part}" must not start with a dot.`);
    if (part.endsWith(".lock")) add("lock", `The component "${part}" must not end with ".lock".`);
  }
  if (!oneLevel && !name.includes("/")) add("onelevel", "A full reference name needs at least one slash (for example refs/heads/main).");
  return { ok: problems.length === 0, problems };
}

/** Turns free text into a safe branch/tag component: lower case, ASCII words joined by a dash. */
export function slugify(text: string, max = 50): string {
  const s = text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s.length > max ? s.slice(0, max).replace(/-+$/g, "") : s;
}

export interface Refspec {
  force: boolean;
  src: string;
  dst: string;
  hasColon: boolean;
  kind: "fetch-or-push" | "delete" | "pattern" | "single";
}

export function parseRefspec(raw: string): Refspec {
  let s = raw.trim();
  const force = s.startsWith("+");
  if (force) s = s.slice(1);
  const i = s.indexOf(":");
  const src = i < 0 ? s : s.slice(0, i);
  const dst = i < 0 ? "" : s.slice(i + 1);
  const kind = i >= 0 && src === "" ? "delete" : src.includes("*") || dst.includes("*") ? "pattern" : i < 0 ? "single" : "fetch-or-push";
  return { force, src, dst, hasColon: i >= 0, kind };
}

export function validateRefspec(raw: string): RefProblem[] {
  const problems: RefProblem[] = [];
  const add = (code: string, en: string) => problems.push({ code, en });
  const t = raw.trim();
  if (!t) return [{ code: "empty", en: "The refspec is empty." }];
  const r = parseRefspec(t);
  if (/\s/.test(t)) add("space", "A refspec must not contain whitespace.");
  if (r.kind === "delete" && r.dst === "")
    add("emptyboth", 'The refspec ":" matches only with push.default=matching; name the destination to delete.');
  if (r.force && r.kind === "delete") add("forcedelete", 'A "+" has no effect on a delete refspec.');
  for (const [label, v] of [
    ["source", r.src],
    ["destination", r.dst],
  ] as const) {
    if (v === "") continue;
    if (/^[0-9a-f]{40}([0-9a-f]{24})?$/.test(v) && label === "source") continue;
    if (v === "HEAD" || /^HEAD[~^@]/.test(v)) continue;
    const c = checkRefName(v, { allowOneLevel: true, pattern: true });
    for (const p of c.problems)
      if (!(label === "source" && ["badchar"].includes(p.code) && /[~^]/.test(v))) add(`${label}-${p.code}`, `${label}: ${p.en}`);
  }
  if (r.src.includes("*") !== r.dst.includes("*") && r.dst !== "" && r.src !== "")
    add("starmismatch", "A pattern needs one asterisk on both sides.");
  if (r.kind === "single" && r.src.includes("*")) add("pattern-single", "A pattern refspec needs a colon and a destination.");
  return problems;
}

export const isFullHash = (s: string): boolean => /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(s);
export const isShortHash = (s: string): boolean => /^[0-9a-f]{4,64}$/i.test(s);

/** A conservative check for a revision argument (hash, ref, ancestry syntax) used before it reaches a command line. */
export function safeRev(s: string): boolean {
  return s.length > 0 && !s.startsWith("-") && !/[\u0000-\u001f\u007f\s;&|`$<>"'\\]/.test(s);
}

/** `abc1234` style abbreviation. */
export const abbrev = (hash: string, n = 7): string => hash.slice(0, Math.max(4, Math.min(n, hash.length)));
