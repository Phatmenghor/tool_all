/* Semantic comparison of two nginx configs: blocks are matched by identity (server_name, location, upstream name), so
 * formatting, comments and block order never show up as differences. */
import { parse, type DirectiveNode, type Node } from "./parser";

export interface ConfigChange {
  kind: "added" | "removed" | "changed";
  path: string;
  before?: string;
  after?: string;
}

const argStr = (d: DirectiveNode) => d.args.map((a) => a.raw).join(" ");

function identity(d: DirectiveNode): string {
  if (d.name === "server" && d.block) {
    const names = d.block
      .filter((c): c is DirectiveNode => c.type === "directive" && c.name === "server_name")
      .flatMap((c) => c.args.map((a) => a.value));
    const listen = d.block.find((c): c is DirectiveNode => c.type === "directive" && c.name === "listen");
    return `server[${names.join(",") || "(no name)"}${listen ? " " + listen.args[0]?.value : ""}]`;
  }
  return `${d.name}${d.args.length ? " " + argStr(d) : ""}`;
}

function flatten(nodes: Node[], path: string, out: Map<string, string[]>): void {
  const used = new Map<string, number>();
  for (const n of nodes) {
    if (n.type !== "directive") continue;
    if (n.block) {
      let id = identity(n);
      const k = `${path} > ${id}`;
      const c = (used.get(k) ?? 0) + 1;
      used.set(k, c);
      if (c > 1) id += ` #${c}`;
      const key = `${path} > ${id}`;
      out.set(`${key} {}`, [""]);
      flatten(n.block, key, out);
    } else {
      const key = `${path} > ${n.name}`;
      out.set(key, [...(out.get(key) ?? []), argStr(n)]);
    }
  }
}

/** Differences between two configs, in path order. */
export function compareConfigs(a: string, b: string): ConfigChange[] {
  const ma = new Map<string, string[]>();
  const mb = new Map<string, string[]>();
  flatten(parse(a).nodes, "main", ma);
  flatten(parse(b).nodes, "main", mb);
  const keys = [...new Set([...ma.keys(), ...mb.keys()])];
  const out: ConfigChange[] = [];
  for (const key of keys) {
    const la = [...(ma.get(key) ?? [])];
    const lb = [...(mb.get(key) ?? [])];
    const path = key.endsWith(" {}") ? key.slice(0, -3) : key;
    if (key.endsWith(" {}")) {
      if (!la.length) out.push({ kind: "added", path });
      else if (!lb.length) out.push({ kind: "removed", path });
      continue;
    }
    // Drop identical values (multiset), then pair the leftovers.
    for (const v of [...la]) {
      const i = lb.indexOf(v);
      if (i >= 0) {
        lb.splice(i, 1);
        la.splice(la.indexOf(v), 1);
      }
    }
    const pairs = Math.min(la.length, lb.length);
    for (let i = 0; i < pairs; i++) out.push({ kind: "changed", path, before: la[i], after: lb[i] });
    for (const v of la.slice(pairs)) out.push({ kind: "removed", path, before: v });
    for (const v of lb.slice(pairs)) out.push({ kind: "added", path, after: v });
  }
  return out;
}

export function changesToText(changes: ConfigChange[]): string {
  if (!changes.length) return "The two configurations are equivalent (formatting and comments ignored).\n";
  return (
    changes
      .map((c) => {
        if (c.kind === "added") return `+ ${c.path}${c.after !== undefined ? ` ${c.after}` : ""}`;
        if (c.kind === "removed") return `- ${c.path}${c.before !== undefined ? ` ${c.before}` : ""}`;
        return `~ ${c.path}\n    was: ${c.before}\n    now: ${c.after}`;
      })
      .join("\n") + "\n"
  );
}
