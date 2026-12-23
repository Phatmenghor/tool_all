/* Prints a parsed nginx config with canonical indentation. Comments and (single) blank lines are kept; quoting is kept as written. */
import { parse, type Arg, type DirectiveNode, type Node } from "../parser";

export interface FormatOptions {
  /** Spaces per level, or "tab". */
  indent: number | "tab";
  /** Keep a single blank line where the source had one or more. */
  keepBlankLines: boolean;
  keepComments: boolean;
  /** Remove all line breaks and indentation (comments, when kept, stay on their own line). */
  minify: boolean;
  /** Blank line between top-level blocks and between server/location siblings (when not already there). */
  separateBlocks: boolean;
}

export const DEFAULT_FORMAT: FormatOptions = {
  indent: 4,
  keepBlankLines: true,
  keepComments: true,
  minify: false,
  separateBlocks: false,
};

const argText = (a: Arg) => a.raw;

function head(d: DirectiveNode): string {
  return [d.name, ...d.args.map(argText)].join(" ");
}

const BLOCKS_TO_SEPARATE = new Set(["server", "location", "upstream", "map", "geo", "http", "stream", "events", "types", "limit_except"]);

function printNodes(nodes: Node[], o: FormatOptions, depth: number, out: string[]): void {
  const unit = o.indent === "tab" ? "\t" : " ".repeat(o.indent);
  const pad = unit.repeat(depth);
  const list = o.keepComments ? nodes : nodes.filter((n) => n.type !== "comment");
  let prevWasBlock = false;
  list.forEach((n, idx) => {
    const wantBlank =
      idx > 0 &&
      ((o.keepBlankLines && n.blankBefore) ||
        (o.separateBlocks && ((n.type === "directive" && n.block && BLOCKS_TO_SEPARATE.has(n.name)) || prevWasBlock)));
    if (wantBlank && out[out.length - 1] !== "") out.push("");
    if (n.type === "comment") {
      out.push(pad + n.text);
      prevWasBlock = false;
      return;
    }
    const tc = o.keepComments && n.trailingComment ? ` ${n.trailingComment}` : "";
    if (!n.block) {
      out.push(`${pad}${head(n)};${tc}`);
      prevWasBlock = false;
      return;
    }
    out.push(`${pad}${head(n)} {${tc}`);
    printNodes(n.block, o, depth + 1, out);
    out.push(`${pad}}${o.keepComments && n.endComment ? ` ${n.endComment}` : ""}`);
    prevWasBlock = true;
  });
}

function minifyNodes(nodes: Node[], o: FormatOptions): string {
  const parts: string[] = [];
  for (const n of nodes) {
    if (n.type === "comment") {
      if (o.keepComments) parts.push(`${n.text}\n`);
      continue;
    }
    if (!n.block) parts.push(`${head(n)};`);
    else parts.push(`${head(n)}{${minifyNodes(n.block, o)}}`);
  }
  return parts.join(" ").replace(/\n /g, "\n");
}

/** Print nodes with the given options. */
export function printNodesToString(nodes: Node[], options: Partial<FormatOptions> = {}): string {
  const o = { ...DEFAULT_FORMAT, ...options };
  if (o.minify) return minifyNodes(nodes, o).trim() + "\n";
  const out: string[] = [];
  printNodes(nodes, o, 0, out);
  return out.join("\n") + "\n";
}

export interface FormatResult {
  text: string;
  issues: ReturnType<typeof parse>["issues"];
}

/** Parse then print. Returns the original text untouched when the structure is broken (braces), so nothing is lost. */
export function formatConfig(src: string, options: Partial<FormatOptions> = {}): FormatResult {
  const { nodes, issues } = parse(src);
  const structural = issues.some((i) => i.code === "NGX002" || i.code === "NGX003" || i.code === "NGX004");
  if (structural) return { text: src, issues };
  return { text: printNodesToString(nodes, options), issues };
}
