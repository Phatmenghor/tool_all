/* A tiny, dependency-free syntax tint. It colours one line at a time; it is a reading aid, not a parser. */
import type { CodeLanguage } from "../lib/types";

export type TokenKind = "key" | "string" | "number" | "keyword" | "comment" | "punct" | "tag" | "attr" | "heading" | "plain";
export interface Token {
  text: string;
  kind: TokenKind;
}

/** Colour classes (light and dark) for each token kind. */
export const TOKEN_CLASS: Record<TokenKind, string> = {
  key: "text-sky-700 dark:text-sky-300",
  string: "text-emerald-700 dark:text-emerald-300",
  number: "text-amber-700 dark:text-amber-300",
  keyword: "text-violet-700 dark:text-violet-300",
  comment: "italic text-muted-foreground",
  punct: "text-muted-foreground",
  tag: "text-rose-700 dark:text-rose-300",
  attr: "text-amber-700 dark:text-amber-300",
  heading: "font-semibold text-sky-700 dark:text-sky-300",
  plain: "",
};

const KEYWORDS = new Set(
  (
    "abstract as async await break case catch class const continue declare default delete do else enum export extends false final finally for from function get if implements import in instanceof interface is let namespace new null of override package private protected public readonly return set static super switch this throw true try type typeof undefined var void while with yield " +
    "def elif lambda pass raise None True False and or not fun val when object data struct impl fn mut pub use mod trait self func go defer chan select range map string int number boolean any unknown never bigint symbol Optional required"
  ).split(" "),
);

const SQL_WORDS = new Set(
  "SELECT FROM WHERE AND OR NOT NULL INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE ALTER DROP INDEX JOIN LEFT RIGHT INNER OUTER FULL ON AS GROUP BY ORDER HAVING LIMIT OFFSET UNION ALL DISTINCT CASE WHEN THEN ELSE END IN IS LIKE BETWEEN EXISTS PRIMARY KEY FOREIGN REFERENCES DEFAULT CONSTRAINT UNIQUE ASC DESC WITH".split(
    " ",
  ),
);

const push = (out: Token[], text: string, kind: TokenKind) => {
  if (text) out.push({ text, kind });
};

/** Runs `re` over `line`; each match is classified by `classify`, everything between matches is plain. */
function scan(line: string, re: RegExp, classify: (m: RegExpExecArray) => TokenKind): Token[] {
  const out: Token[] = [];
  let last = 0;
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m[0] === "") {
      re.lastIndex++;
      continue;
    }
    push(out, line.slice(last, m.index), "plain");
    push(out, m[0], classify(m));
    last = m.index + m[0].length;
  }
  push(out, line.slice(last), "plain");
  return out;
}

const JSON_RE = /("(?:\\.|[^"\\])*")(\s*:)?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b|[{}[\],:]/g;
const CODE_RE =
  /(\/\/.*|#.*|--.*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_][A-Za-z0-9_]*)\b|([{}()[\];:,<>=+*/|&!?.-]+)/g;
const YAML_KEY_RE = /^(\s*(?:-\s+)?)([^\s#:'"][^:#]*?)(:)(\s|$)/;
const HTML_RE = /(<\/?[A-Za-z][\w:-]*)|(\s[\w:-]+)(=)|("[^"]*"|'[^']*')|(\/?>)/g;

function codeTokens(line: string, words: Set<string>, ci: boolean): Token[] {
  const out: Token[] = [];
  let last = 0;
  CODE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CODE_RE.exec(line))) {
    push(out, line.slice(last, m.index), "plain");
    let kind: TokenKind = "plain";
    if (m[1]) kind = "comment";
    else if (m[2]) kind = "string";
    else if (m[3]) kind = "number";
    else if (m[4]) kind = words.has(ci ? m[4].toUpperCase() : m[4]) ? "keyword" : "plain";
    else if (m[5]) kind = "punct";
    push(out, m[0], kind);
    last = m.index + m[0].length;
  }
  push(out, line.slice(last), "plain");
  return out;
}

/** Splits a line of code into coloured tokens. */
export function tokenizeLine(line: string, lang: CodeLanguage): Token[] {
  if (line.length > 2000) return [{ text: line, kind: "plain" }];
  switch (lang) {
    case "json":
      return scan(line, JSON_RE, (m) => {
        if (m[1] !== undefined) return m[2] ? "key" : "string";
        const t = m[0];
        if (/^-?\d/.test(t)) return "number";
        if (t === "true" || t === "false" || t === "null") return "keyword";
        return "punct";
      });
    case "sql":
      return codeTokens(line, SQL_WORDS, true);
    case "typescript":
    case "code":
      return codeTokens(line, KEYWORDS, false);
    case "yaml": {
      const km = YAML_KEY_RE.exec(line);
      if (km) {
        const out: Token[] = [];
        push(out, km[1], "plain");
        push(out, km[2], "key");
        push(out, km[3], "punct");
        const rest = line.slice(km[0].length - km[4].length);
        out.push(...codeTokens(rest, KEYWORDS, false));
        return out;
      }
      return codeTokens(line, KEYWORDS, false);
    }
    case "html":
      return scan(line, HTML_RE, (m) => (m[1] ? "tag" : m[2] ? "attr" : m[3] ? "punct" : m[4] ? "string" : "tag"));
    case "markdown":
      if (/^#{1,6}\s/.test(line)) return [{ text: line, kind: "heading" }];
      return scan(line, /(`[^`]+`)|(^\s*(?:[-*+]|\d+\.)\s)/g, (m) => (m[1] ? "string" : "punct"));
    case "csv":
      return scan(line, /,/g, () => "punct");
    default:
      return [{ text: line, kind: "plain" }];
  }
}
