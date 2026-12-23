/* Tokenizer and parser for nginx configuration syntax: directives, blocks, comments (kept), quoted strings, variables and
 * include. The parser never throws: structural problems come back as `issues` with line and column. */
import { ClientToolError } from "../shared/report";

export interface Pos {
  line: number;
  col: number;
}

export interface Arg {
  /** Value without the surrounding quotes. */
  value: string;
  /** Text exactly as written (with quotes). */
  raw: string;
  quote: '"' | "'" | null;
  line: number;
  col: number;
}

export interface DirectiveNode {
  type: "directive";
  name: string;
  args: Arg[];
  /** Child nodes when the directive opens a `{ }` block. */
  block?: Node[];
  line: number;
  col: number;
  endLine: number;
  /** A comment on the same line after `;` or `{`. */
  trailingComment?: string;
  /** A comment on the line of the closing `}`. */
  endComment?: string;
  /** One or more blank lines before this node in the source. */
  blankBefore: boolean;
}

export interface CommentNode {
  type: "comment";
  text: string;
  line: number;
  col: number;
  blankBefore: boolean;
}

export type Node = DirectiveNode | CommentNode;

export type ParseCode = "NGX001" | "NGX002" | "NGX003" | "NGX004" | "NGX005";

export interface ParseIssue {
  code: ParseCode;
  message: string;
  line: number;
  col: number;
}

export interface ParseResult {
  nodes: Node[];
  issues: ParseIssue[];
}

interface Tok {
  kind: "word" | "sym" | "comment";
  text: string;
  raw: string;
  quote: '"' | "'" | null;
  line: number;
  col: number;
  /** Blank lines directly before the token. */
  blank: boolean;
  /** True when a newline separates this token from the previous one. */
  nl: boolean;
}

function tokenize(src: string, issues: ParseIssue[]): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  let line = 1;
  let col = 1;
  let newlinesSince = 0;
  let sawAny = false;
  const adv = (n = 1) => {
    for (let k = 0; k < n; k++) {
      if (src[i] === "\n") {
        line++;
        col = 1;
        newlinesSince++;
      } else col++;
      i++;
    }
  };
  const push = (t: Omit<Tok, "blank" | "nl">) => {
    out.push({ ...t, blank: sawAny && newlinesSince >= 2, nl: newlinesSince >= 1 || !sawAny });
    newlinesSince = 0;
    sawAny = true;
  };
  while (i < src.length) {
    const c = src[i];
    if (c === "\n" || c === " " || c === "\t" || c === "\r" || c === "\ufeff") {
      adv();
      continue;
    }
    if (c === "#") {
      const sl = line;
      const sc = col;
      let j = i;
      while (j < src.length && src[j] !== "\n") j++;
      const text = src.slice(i, j).replace(/\r$/, "");
      adv(j - i);
      push({ kind: "comment", text, raw: text, quote: null, line: sl, col: sc });
      continue;
    }
    if (c === "{" || c === "}" || c === ";") {
      push({ kind: "sym", text: c, raw: c, quote: null, line, col });
      adv();
      continue;
    }
    const sl = line;
    const sc = col;
    if (c === '"' || c === "'") {
      let j = i + 1;
      let val = "";
      let closed = false;
      while (j < src.length) {
        if (src[j] === "\\" && j + 1 < src.length) {
          val += src[j] + src[j + 1];
          j += 2;
          continue;
        }
        if (src[j] === c) {
          closed = true;
          break;
        }
        val += src[j];
        j++;
      }
      const raw = src.slice(i, closed ? j + 1 : j);
      adv(raw.length);
      if (!closed) issues.push({ code: "NGX004", message: "Unterminated quoted string.", line: sl, col: sc });
      push({ kind: "word", text: val, raw, quote: c as '"' | "'", line: sl, col: sc });
      continue;
    }
    // A bare word ends at whitespace, ; { } (but `${var}` keeps its braces) or a quote that follows text? (nginx keeps it as part of the word)
    let j = i;
    while (j < src.length) {
      const d = src[j];
      if (d === " " || d === "\t" || d === "\n" || d === "\r" || d === ";" || d === "{" || d === "}") {
        if (d === "{" && j > i && src[j - 1] === "$") {
          const end = src.indexOf("}", j);
          if (end !== -1 && !src.slice(j, end).includes("\n")) {
            j = end + 1;
            continue;
          }
        }
        break;
      }
      if (d === "\\" && j + 1 < src.length) {
        j += 2;
        continue;
      }
      j++;
    }
    const text = src.slice(i, j);
    adv(j - i);
    push({ kind: "word", text, raw: text, quote: null, line: sl, col: sc });
  }
  return out;
}

/** Parse nginx configuration text into nodes. */
export function parse(src: string): ParseResult {
  const issues: ParseIssue[] = [];
  const toks = tokenize(src, issues);
  let p = 0;

  const parseBlock = (depth: number, opener: DirectiveNode | null): Node[] => {
    const nodes: Node[] = [];
    let args: Arg[] = [];
    let head: Tok | null = null;
    let blank = false;
    while (p < toks.length) {
      const t = toks[p];
      if (t.kind === "comment") {
        p++;
        // A comment on the same line as the previous `;`/`{` is a trailing comment.
        const prev = nodes[nodes.length - 1];
        const sameLineAsPrev = !t.nl && !head;
        if (sameLineAsPrev && prev && prev.type === "directive" && !prev.trailingComment && !prev.block) prev.trailingComment = t.text;
        else if (sameLineAsPrev && !prev && opener && !opener.trailingComment && toks[p - 2]?.text === "{") opener.trailingComment = t.text;
        else nodes.push({ type: "comment", text: t.text, line: t.line, col: t.col, blankBefore: t.blank });
        continue;
      }
      if (t.kind === "sym" && t.text === "}") {
        if (head) {
          issues.push({
            code: "NGX001",
            message: `Missing ";" after "${head.text}${args.length ? " " + args.map((a) => a.raw).join(" ") : ""}".`,
            line: head.line,
            col: head.col,
          });
          nodes.push({
            type: "directive",
            name: head.raw,
            args,
            line: head.line,
            col: head.col,
            endLine: head.line,
            blankBefore: blank,
          });
          head = null;
          args = [];
        }
        if (depth === 0) {
          issues.push({ code: "NGX002", message: 'Unexpected "}" without a matching "{".', line: t.line, col: t.col });
          p++;
          continue;
        }
        return nodes;
      }
      if (t.kind === "sym" && t.text === ";") {
        p++;
        if (!head) {
          issues.push({ code: "NGX005", message: 'Unexpected ";" (empty statement).', line: t.line, col: t.col });
          continue;
        }
        nodes.push({
          type: "directive",
          name: head.raw,
          args,
          line: head.line,
          col: head.col,
          endLine: t.line,
          blankBefore: blank,
        });
        head = null;
        args = [];
        continue;
      }
      if (t.kind === "sym" && t.text === "{") {
        p++;
        if (!head) {
          issues.push({ code: "NGX005", message: 'Unexpected "{" without a directive name.', line: t.line, col: t.col });
          parseBlock(depth + 1, null);
          if (p < toks.length) p++;
          continue;
        }
        const node: DirectiveNode = {
          type: "directive",
          name: head.raw,
          args,
          block: [],
          line: head.line,
          col: head.col,
          endLine: head.line,
          blankBefore: blank,
        };
        head = null;
        args = [];
        node.block = parseBlock(depth + 1, node);
        const close = toks[p];
        if (close && close.kind === "sym" && close.text === "}") {
          node.endLine = close.line;
          p++;
          const after = toks[p];
          if (after && after.kind === "comment" && !after.nl) {
            node.endComment = after.text;
            p++;
          }
        } else {
          issues.push({
            code: "NGX003",
            message: `Unclosed block: "${node.name}" is missing its closing "}".`,
            line: node.line,
            col: node.col,
          });
        }
        nodes.push(node);
        continue;
      }
      // A word: start of a directive or an argument.
      p++;
      if (!head) {
        head = t;
        blank = t.blank;
      } else {
        args.push({ value: t.text, raw: t.raw, quote: t.quote, line: t.line, col: t.col });
      }
    }
    if (head) {
      issues.push({ code: "NGX001", message: `Missing ";" after "${head.text}" at the end of the file.`, line: head.line, col: head.col });
      nodes.push({ type: "directive", name: head.raw, args, line: head.line, col: head.col, endLine: head.line, blankBefore: blank });
    }
    return nodes;
  };

  const nodes = parseBlock(0, null);
  return { nodes, issues };
}

/** Depth-first walk over every directive with its ancestor chain. */
export function walk(nodes: Node[], fn: (d: DirectiveNode, parents: DirectiveNode[]) => void, parents: DirectiveNode[] = []): void {
  for (const n of nodes) {
    if (n.type !== "directive") continue;
    fn(n, parents);
    if (n.block) walk(n.block, fn, [...parents, n]);
  }
}

/** Find directives by name anywhere in the tree. */
export function findAll(nodes: Node[], name: string): DirectiveNode[] {
  const out: DirectiveNode[] = [];
  walk(nodes, (d) => {
    if (d.name === name) out.push(d);
  });
  return out;
}

/** Make an argument from a plain value, quoting it when nginx needs quotes. */
export function mkArg(value: string, forceQuote = false): Arg {
  const needs = forceQuote || value === "" || /[\s;{}"'#]/.test(value) || /^\$?\{/.test(value);
  if (!needs) return { value, raw: value, quote: null, line: 0, col: 0 };
  const q = value.includes('"') && !value.includes("'") && !value.includes("\\") ? "'" : '"';
  const raw = q === '"' ? `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` : `'${value}'`;
  return { value, raw, quote: q, line: 0, col: 0 };
}

/** Make an argument from text that is already written the way it should appear (quotes included). */
export const rawArg = (raw: string): Arg => {
  const quote = raw.startsWith('"') ? '"' : raw.startsWith("'") ? "'" : null;
  return { value: quote ? raw.slice(1, -1) : raw, raw, quote, line: 0, col: 0 };
};

/** Security gate for generated text: a raw directive name or argument may be a word, `$var`, `${var}` or properly closed quotes,
 * but must not contain an unquoted `;`, `{`, `}`, `#` comment start or a line break. Otherwise a user field could end the
 * directive and inject more of them. Throws a ClientToolError (the value came from a tool option). */
export function assertSafeRaw(raw: string, what = "value"): string {
  const bad = (why: string): never => {
    throw new ClientToolError(
      "INVALID_OPTION",
      `The ${what} "${raw.length > 40 ? raw.slice(0, 40) + "..." : raw}" ${why}`.replace(/[\r\n]/g, " "),
    );
  };
  let q: string | null = null;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === "\n" || c === "\r" || c === "\0") bad("must not contain line breaks.");
    if (q) {
      if (c === "\\") i++;
      else if (c === q) {
        q = null;
        if (i + 1 < raw.length && !/[\s)]/.test(raw[i + 1])) bad("has text right after a closing quote.");
      }
      continue;
    }
    // nginx opens a quoted string only at the start of a word; a quote inside a word is a plain character
    if ((c === '"' || c === "'") && (i === 0 || /\s/.test(raw[i - 1]))) q = c;
    else if (c === ";" || c === "}") bad("must not contain ; or } outside quotes.");
    else if (c === "{") {
      const m = /^\{[A-Za-z0-9_]+\}/.exec(raw.slice(i));
      if (i > 0 && raw[i - 1] === "$" && m) i += m[0].length - 1;
      else bad("must not contain { outside quotes.");
    } else if (c === "#" && (i === 0 || /\s/.test(raw[i - 1]))) bad("must not start a comment (#).");
  }
  if (q) bad("has an unclosed quote.");
  return raw;
}

export function mkDirective(name: string, args: (string | Arg)[] = [], block?: Node[]): DirectiveNode {
  assertSafeRaw(name, "directive name");
  if (/\s/.test(name.replace(/"[^"]*"|'[^']*'/g, ""))) assertSafeRaw(name + ";", "directive name");
  return {
    type: "directive",
    name,
    args: args.map((a) => (typeof a === "string" ? rawArg(assertSafeRaw(a, "argument")) : a)),
    ...(block ? { block } : {}),
    line: 0,
    col: 0,
    endLine: 0,
    blankBefore: false,
  };
}
