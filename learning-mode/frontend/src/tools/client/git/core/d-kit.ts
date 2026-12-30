/* Shared kit of agent D: re-exports the option builders and the tool constructor of the family kit, and adds YAML/shell/Markdown helpers.
 * Everything here produces text only. Nothing runs Git and nothing contacts a host. */
import { stringify } from "yaml";
import { LIMITS, fail } from "./errors";
import { invalid } from "./c-kit";

export {
  O,
  bo,
  bullets,
  clean,
  destructive,
  inp,
  invalid,
  lines,
  needText,
  nu,
  out,
  pathArg,
  psq,
  q,
  rawLines,
  refName,
  se,
  sq,
  ta,
  title,
  tool,
  tx,
} from "./c-kit";
export type { GitOption, GitTool, Opts, Pair, Sample } from "./c-kit";
export { LIMITS, fail };

/** YAML text from a plain object (block style, no line folding, 2-space indent). */
export const yml = (value: unknown): string =>
  stringify(value, { lineWidth: 0, indent: 2, defaultStringType: "PLAIN", defaultKeyType: "PLAIN", aliasDuplicateObjects: false });

/** A plain Markdown/YAML comment block. */
export const hash = (lines: readonly string[]): string => lines.map((l) => (l ? `# ${l}` : "#")).join("\n");

/** Masks credentials in remote URLs (scheme://user:secret@host) and well-known token prefixes. Used before any pasted text is echoed. */
export function maskSecrets(text: string): string {
  return text
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)([^\s/@:]+)(?::[^\s/@]*)?@/gi, "$1***@")
    .replace(/\b(gh[pousr]_)[A-Za-z0-9]{8,}/g, "$1********")
    .replace(/\b(github_pat_)[A-Za-z0-9_]{8,}/g, "$1********")
    .replace(/\b(glpat-)[A-Za-z0-9_-]{8,}/g, "$1********")
    .replace(/\b(xox[abprs]-)[A-Za-z0-9-]{8,}/g, "$1********")
    .replace(/\b(AKIA|ASIA)[A-Z0-9]{12,}/g, "$1************")
    .replace(/\b(Authorization:\s*(?:Bearer|Basic|token)\s+)\S+/gi, "$1********")
    .replace(/(\b(?:password|passwd|token|secret|api[_-]?key)\s*[=:]\s*)("[^"\n]*"|'[^'\n]*'|[^\s"']+)/gi, "$1********");
}

/** Rejects text with NUL or a lone surrogate and returns the normalized lines (blank lines kept). Used by analyzers of pasted output. */
export function textLines(text: string, max = 100_000): string[] {
  if (text.includes("\0")) invalid("the text contains a NUL byte");
  if (/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(text)) invalid("the text contains a lone surrogate");
  const all = text.split(/\r\n|\r|\n/);
  if (all.length > max) fail("cTooMany", { max });
  for (const l of all) if (l.length > 20_000) fail("cLineTooLong", { max: 20_000 });
  return all;
}

/** Up to `n` related slugs from `list` (never the tool itself). */
export const rel = (self: string, list: readonly string[], n = 4): string[] => list.filter((s) => s !== self).slice(0, n);

/** Picks `n` related slugs for each member of a group list. */
export const relFor =
  (list: readonly string[], extra: readonly string[] = []): ((self: string) => string[]) =>
  (self) =>
    [...list.filter((s) => s !== self).slice(0, 3), ...extra].slice(0, 5);

/** A safe single-line value (project, image or host name): letters, digits and . _ - / : @ + only. */
export function ident(value: string, name: string, max = 120): string {
  const v = value.trim();
  if (!v) invalid(`${name} is empty`);
  if (v.length > max || !/^[A-Za-z0-9][A-Za-z0-9._/:@+-]*$/.test(v))
    invalid(`${name} "${v.slice(0, 40)}" has characters that are not allowed`);
  return v;
}

/** Free text for a title or description: one line, no control characters, no lone surrogates. */
export function oneLine(value: string, name: string, max = 200): string {
  if (/[\u0000-\u001f\u007f]/.test(value)) invalid(`${name} contains a control character`);
  if (/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(value)) invalid(`${name} contains a lone surrogate`);
  if (value.length > max) invalid(`${name} is longer than ${max} characters`);
  return value.trim();
}

/** Splits a comma or newline separated option into trimmed non-empty items. */
export const items = (v: string): string[] =>
  v
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);

/** Rejects a URL that carries credentials (user:token@host) and returns the trimmed URL. An SSH user name is not a credential. */
export function noCredUrl(value: string, name = "url"): string {
  const v = oneLine(value, name, 2000);
  if (
    /^[a-z][a-z0-9+.-]*:\/\/[^/\s@]*:[^/\s@]*@/i.test(v) ||
    (/^[a-z][a-z0-9+.-]*:\/\/[^/\s@]+@/i.test(v) && !/^(git\+)?ssh:\/\//i.test(v))
  )
    invalid(`${name} contains credentials; use a credential helper or SSH instead of putting a token in the URL`);
  return v;
}

/** A relative path inside a repository: no `..`, no leading dash or slash, no spaces or shell characters. */
export function relPath(value: string, name: string, max = 150): string {
  const v = value.trim();
  if (!v) invalid(`${name} is empty`);
  if (v.length > max || v.startsWith("-") || v.startsWith("/") || v.split("/").includes("..") || !/^[A-Za-z0-9._/@+-]+$/.test(v))
    invalid(`${name} "${v.slice(0, 40)}" must be a relative path of letters, digits and . _ - / only`);
  return v;
}
