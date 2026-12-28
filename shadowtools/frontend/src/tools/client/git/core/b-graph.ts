/* Commit graph helpers: parse pasted `git log` output into nodes, merge bases, ahead/behind, lane layout, ASCII / Mermaid / Graphviz / SVG output. */
import { fail } from "./errors";

export interface GNode {
  id: string;
  parents: string[];
  refs: string[];
  subject: string;
  author?: string;
  date?: string;
}

export interface GraphParse {
  nodes: GNode[];
  /** True when the input had no parent information and a linear history was assumed. */
  linearGuess: boolean;
  skipped: number;
}

const GRAPH_PREFIX = /^[*|\\/_ \-.]+(?=[0-9a-f]{4,40}\b)/;

function splitRefs(d: string): string[] {
  return d
    .replace(/^\s*\(|\)\s*$/g, "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Accepted line formats (one commit per line, newest first):
 *  1. `id|parent parent|refs|subject`   from git log --format="%h|%p|%D|%s"
 *  2. `id parent parent | refs | subject` (the same with spaces around the bars)
 *  3. `git log --oneline --decorate [--graph]` lines: `abc1234 (HEAD -> main) subject` (parents are guessed as the next line)
 */
export function parseGraphLog(text: string, max = 5000): GraphParse {
  const nodes: GNode[] = [];
  let skipped = 0;
  let sawParents = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\u001b\[[0-9;]*m/g, "");
    if (!line.trim()) continue;
    if (nodes.length >= max) fail("bTooBig", { max, what: "commits" });
    if (line.includes("|") && /^\s*[0-9A-Za-z]{2,40}(\s+[0-9A-Za-z]{2,40})*\s*\|/.test(line.replace(GRAPH_PREFIX, ""))) {
      const body = line.replace(GRAPH_PREFIX, "");
      // format 2 has a space before the first bar; refs may be empty ("a2 a1 | | subject")
      if (/^[^|]*\s\|/.test(body)) {
        const [head, refs = "", ...rest] = body.split("|");
        const ids = head.trim().split(/\s+/);
        nodes.push({ id: ids[0], parents: ids.slice(1), refs: splitRefs(refs.trim()), subject: rest.join("|").trim() });
      } else {
        const [id, parents = "", refs = "", ...rest] = body.split("|");
        nodes.push({
          id: id.trim(),
          parents: parents.trim().split(/\s+/).filter(Boolean),
          refs: splitRefs(refs),
          subject: rest.join("|").trim(),
        });
      }
      sawParents = true;
      continue;
    }
    const body = line.replace(GRAPH_PREFIX, "");
    const m = /^([0-9a-f]{4,40})(?:\s+\(([^)]*)\))?\s*(.*)$/i.exec(body);
    if (!m) {
      skipped += 1;
      continue;
    }
    nodes.push({ id: m[1], parents: [], refs: m[2] ? splitRefs(m[2]) : [], subject: m[3].trim() });
  }
  if (nodes.length === 0) fail("bParse", { what: "git log", detail: "no commit lines were found" });
  const linearGuess = !sawParents;
  if (linearGuess) nodes.forEach((n, i) => (n.parents = i + 1 < nodes.length ? [nodes[i + 1].id] : []));
  return { nodes, linearGuess, skipped };
}

export class Graph {
  readonly byId = new Map<string, GNode>();
  constructor(readonly nodes: readonly GNode[]) {
    for (const n of nodes) this.byId.set(n.id, n);
  }
  /** Finds a node by full id or unique prefix; names match a ref decoration. */
  find(q: string): GNode | undefined {
    const t = q.trim();
    if (this.byId.has(t)) return this.byId.get(t);
    const byPrefix = this.nodes.filter((n) => n.id.startsWith(t) || t.startsWith(n.id));
    if (byPrefix.length === 1 && t.length >= 4) return byPrefix[0];
    const byRef = this.nodes.filter((n) => n.refs.some((r) => r === t || r.endsWith(`-> ${t}`) || r === `tag: ${t}`));
    return byRef.length >= 1 ? byRef[0] : undefined;
  }
  ancestors(id: string): Set<string> {
    const seen = new Set<string>();
    const stack = [id];
    while (stack.length) {
      const c = stack.pop()!;
      if (seen.has(c)) continue;
      seen.add(c);
      for (const p of this.byId.get(c)?.parents ?? []) stack.push(this.byId.get(p)?.id ?? p);
    }
    return seen;
  }
  /** git merge-base --all */
  mergeBases(a: string, b: string): string[] {
    const aa = this.ancestors(a);
    const common = [...this.ancestors(b)].filter((x) => aa.has(x));
    const covered = new Set<string>();
    for (const c of common) for (const p of this.byId.get(c)?.parents ?? []) for (const x of this.ancestors(p)) covered.add(x);
    return common.filter((c) => !covered.has(c));
  }
  /** Commits only reachable from `a` (a not b) count. */
  only(a: string, b: string): string[] {
    const bb = this.ancestors(b);
    return [...this.ancestors(a)].filter((x) => !bb.has(x));
  }
  roots(): GNode[] {
    return this.nodes.filter((n) => n.parents.length === 0 || n.parents.every((p) => !this.byId.has(p)));
  }
}

const short = (id: string): string => id.slice(0, 7);

export interface Placed {
  node: GNode;
  row: number;
  col: number;
}
export interface Layout {
  placed: Placed[];
  columns: number;
  edges: { from: Placed; to?: Placed; toId: string; kind: "first" | "merge" }[];
}

/** Lane assignment: each commit sits in the lane that expects it; new parents open new lanes to the right. */
export function layout(nodes: readonly GNode[]): Layout {
  const placed: Placed[] = [];
  const byId = new Map<string, Placed>();
  let lanes: (string | null)[] = [];
  let maxCols = 1;
  nodes.forEach((node, row) => {
    let col = lanes.indexOf(node.id);
    if (col < 0) {
      col = lanes.indexOf(null);
      if (col < 0) {
        lanes.push(node.id);
        col = lanes.length - 1;
      } else lanes[col] = node.id;
    }
    const p: Placed = { node, row, col };
    placed.push(p);
    byId.set(node.id, p);
    // other lanes that were waiting for this commit end here
    lanes = lanes.map((l, i) => (l === node.id && i !== col ? null : l));
    const [first, ...rest] = node.parents;
    lanes[col] = first ?? null;
    for (const par of rest) {
      if (lanes.includes(par)) continue;
      const free = lanes.indexOf(null);
      if (free >= 0) lanes[free] = par;
      else lanes.push(par);
    }
    maxCols = Math.max(maxCols, lanes.length, col + 1);
    while (lanes.length > 0 && lanes[lanes.length - 1] === null) lanes.pop();
  });
  const edges: Layout["edges"] = [];
  for (const p of placed)
    p.node.parents.forEach((pid, i) => edges.push({ from: p, to: byId.get(pid), toId: pid, kind: i === 0 ? "first" : "merge" }));
  return { placed, columns: maxCols, edges };
}

const decor = (n: GNode): string => (n.refs.length ? ` (${n.refs.join(", ")})` : "");

/** `git log --graph --oneline` look-alike built from the lane layout (an approximation, not byte-identical to git). */
export function asciiGraph(nodes: readonly GNode[], withMessage = true): string[] {
  const out: string[] = [];
  const cols: (string | null)[] = [];
  const row = (marks: string[]) => marks.join(" ").replace(/\s+$/, "");
  for (const n of nodes) {
    let col = cols.indexOf(n.id);
    if (col < 0) {
      col = cols.indexOf(null);
      if (col < 0) {
        cols.push(n.id);
        col = cols.length - 1;
      } else cols[col] = n.id;
    }
    const merging = cols.map((c, i) => (c === n.id && i !== col ? i : -1)).filter((i) => i >= 0);
    // lanes that converge on this commit close in a row above it
    if (merging.length) {
      const m = Array.from({ length: cols.length }, (_, i) =>
        i === col ? "|" : merging.includes(i) || (i > merging[0] && cols[i]) ? "/" : cols[i] ? "|" : " ",
      );
      out.push(row(m));
      for (const i of [...merging].reverse()) cols.splice(i, 1);
    }
    const width = Math.max(cols.length, col + 1);
    const marks = Array.from({ length: width }, (_, i) => (i === col ? "*" : cols[i] ? "|" : " "));
    out.push(`${row(marks)}${withMessage ? ` ${short(n.id)}${decor(n)} ${n.subject}` : ""}`);
    const col2 = cols.indexOf(n.id) >= 0 ? cols.indexOf(n.id) : col;
    const [first, ...rest] = n.parents;
    cols[col2] = first ?? null;
    let insertAt = col2 + 1;
    for (const par of rest) {
      if (cols.includes(par)) continue;
      cols.splice(insertAt, 0, par);
      const w = cols.length;
      const m = Array.from({ length: w }, (_, i) => (i < insertAt ? (cols[i] ? "|" : " ") : i === insertAt ? "\\" : cols[i] ? "\\" : " "));
      out.push(row(m));
      insertAt += 1;
    }
    while (cols.length > 0 && cols[cols.length - 1] === null) cols.pop();
  }
  return out;
}

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function mermaidGraph(nodes: readonly GNode[]): string {
  const lines = ["flowchart BT"];
  for (const n of nodes)
    lines.push(
      `  c${short(n.id)}["${short(n.id)}${n.refs.length ? `<br/>${esc(n.refs.join(", "))}` : ""}<br/>${esc(n.subject.slice(0, 40))}"]`,
    );
  const ids = new Set(nodes.map((n) => n.id));
  for (const n of nodes) for (const p of n.parents) if (ids.has(p)) lines.push(`  c${short(n.id)} --> c${short(p)}`);
  return lines.join("\n");
}

export function dotGraph(nodes: readonly GNode[]): string {
  const lines = ["digraph history {", "  rankdir=BT;", '  node [shape=box, fontname="monospace"];'];
  for (const n of nodes)
    lines.push(
      `  "${short(n.id)}" [label="${short(n.id)}\\n${n.subject.replace(/"/g, "'").slice(0, 40)}${n.refs.length ? `\\n${n.refs.join(", ").replace(/"/g, "'")}` : ""}"];`,
    );
  const ids = new Set(nodes.map((n) => n.id));
  for (const n of nodes) for (const p of n.parents) if (ids.has(p)) lines.push(`  "${short(n.id)}" -> "${short(p)}";`);
  lines.push("}");
  return lines.join("\n");
}

/** Standalone SVG with accessible title/description; one row per commit. */
export function svgGraph(nodes: readonly GNode[], title = "Commit graph"): string {
  const L = layout(nodes);
  const dx = 22;
  const dy = 30;
  const left = 16;
  const textX = left + L.columns * dx + 12;
  const height = nodes.length * dy + 20;
  const width = textX + 420;
  const palette = ["#2563eb", "#16a34a", "#dc2626", "#9333ea", "#ea580c", "#0891b2", "#be185d"];
  const cx = (c: number) => left + c * dx;
  const cy = (r: number) => 18 + r * dy;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="monospace" font-size="12">`,
    `<title>${esc(title)}</title>`,
    `<desc>${esc(
      `${nodes.length} commits, ${L.columns} lane(s). ${nodes
        .map((n) => `${short(n.id)} ${n.subject}`)
        .join("; ")
        .slice(0, 600)}`,
    )}</desc>`,
  ];
  for (const e of L.edges) {
    if (!e.to) continue;
    const c = palette[e.from.col % palette.length];
    const x1 = cx(e.from.col);
    const y1 = cy(e.from.row);
    const x2 = cx(e.to.col);
    const y2 = cy(e.to.row);
    parts.push(
      x1 === x2
        ? `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="2"/>`
        : `<path d="M${x1} ${y1} C${x1} ${y1 + dy / 2} ${x2} ${y2 - dy / 2} ${x2} ${y2}" fill="none" stroke="${c}" stroke-width="2"/>`,
    );
  }
  for (const p of L.placed) {
    const c = palette[p.col % palette.length];
    parts.push(
      `<circle cx="${cx(p.col)}" cy="${cy(p.row)}" r="${p.node.parents.length > 1 ? 7 : 5}" fill="${p.node.parents.length > 1 ? "#fff" : c}" stroke="${c}" stroke-width="2"/>`,
    );
    parts.push(
      `<text x="${textX}" y="${cy(p.row) + 4}">${esc(short(p.node.id))} ${p.node.refs.length ? `<tspan fill="#b45309" font-weight="bold">[${esc(p.node.refs.join(", "))}]</tspan> ` : ""}${esc(p.node.subject.slice(0, 60))}</text>`,
    );
  }
  parts.push("</svg>");
  return parts.join("\n");
}
