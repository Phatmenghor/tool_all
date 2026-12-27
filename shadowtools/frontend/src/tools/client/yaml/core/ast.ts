/* Presentation-aware operations shared by YAML editing tools. */
import { isAlias, isMap, isScalar, isSeq, visit, type Document, type Node } from "yaml";
import { requireSafeAliases, yamlError } from "./index";
import { nodeFingerprint } from "./keys";

export function yamlType(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (Array.isArray(value)) return "sequence";
  if (value instanceof Date) return "timestamp";
  if (value instanceof Uint8Array) return "binary";
  if (value instanceof Set) return "set";
  if (typeof value === "bigint" || (typeof value === "number" && Number.isInteger(value))) return "integer";
  if (typeof value === "object") return "mapping";
  return typeof value;
}

/** JSON-like text for reports. Integers are parsed as bigint and must stay unquoted so 1 and "1" look different. */
export function displayValue(value: unknown): string {
  if (typeof value === "bigint" || (typeof value === "number" && !Number.isFinite(value))) return String(value);
  const mark = "\u0000int:";
  const text = JSON.stringify(value, (_key, item: unknown) => {
    if (typeof item === "bigint") return mark + String(item);
    if (typeof item === "number" && !Number.isFinite(item)) return String(item);
    if (item instanceof Map || item instanceof Set) return [...item];
    return item;
  });
  return text?.replace(/"\\u0000int:(-?\d+)"/g, "$1") ?? "null";
}

export function stripComments(doc: Document) {
  doc.comment = null;
  doc.commentBefore = null;
  visit(doc, {
    Node: (_key, node) => {
      node.comment = null;
      node.commentBefore = null;
      node.spaceBefore = false;
    },
  });
}

export function sortMappings(doc: Document) {
  // Reordering shared anchor definitions can change which value a reference selects.
  const seen = new Set<string>();
  visit(doc, {
    Node: (_key, node) => {
      if ("anchor" in node && node.anchor) {
        if (seen.has(node.anchor)) yamlError("anchorOrder");
        seen.add(node.anchor);
      }
    },
    Map: (_key, map) => {
      map.items.sort((a, b) => sortKey(a.key).localeCompare(sortKey(b.key), "en"));
    },
  });
  requireSafeAliases(doc);
}

export function sortKey(node: unknown): string {
  return isScalar(node) ? String(node.value) : String(node ?? "");
}

export function renameAnchor(doc: Document, anchor: string, replacement: string): number {
  if (!replacement || /[\s,[\]{}]/u.test(replacement)) yamlError("anchorName");
  let found = 0;
  visit(doc, {
    Node: (_key, node) => {
      if ("anchor" in node && node.anchor === replacement && anchor !== replacement) yamlError("anchorExists", { anchor: replacement });
      if ("anchor" in node && node.anchor === anchor) {
        node.anchor = replacement;
        found++;
      }
      if (isAlias(node) && node.source === anchor) node.source = replacement;
    },
  });
  return found;
}

export function duplicateKeys(doc: Document, keep?: "first" | "last") {
  const duplicates: { key: string; offset: number }[] = [];
  visit(doc, {
    Map: (_key, map) => {
      const seen = new Set<string>();
      const omitted = new Set<number>();
      const indexes = Array.from(map.items.keys());
      if (keep === "last") indexes.reverse();
      for (const index of indexes) {
        const node = map.items[index].key;
        if (isScalar(node) && typeof node.value === "symbol") continue; // YAML 1.1 merge key
        const key = nodeFingerprint(node);
        if (seen.has(key)) {
          omitted.add(index);
          duplicates.push({ key: sortKey(node), offset: isScalar(node) ? (node.range?.[0] ?? 0) : 0 });
        }
        seen.add(key);
      }
      if (keep) map.items = map.items.filter((_, index) => !omitted.has(index));
    },
  });
  return duplicates;
}

export interface TreeNode {
  label: string;
  children: TreeNode[];
}

export function describeTree(node: Node | null, key = "$"): TreeNode {
  if (isMap(node))
    return { label: key + " {}", children: node.items.map(({ key, value }) => describeTree((value as Node) ?? null, sortKey(key))) };
  if (isSeq(node))
    return { label: key + " []", children: node.items.map((item, index) => describeTree((item as Node) ?? null, `[${index}]`)) };
  const raw: unknown = isAlias(node) ? null : (node?.value ?? null);
  // Integers stay quoted here until the generated documentation examples for the tree viewer are rebuilt.
  const value = isAlias(node) ? `*${node.source}` : displayValue(raw);
  return { label: `${key}: ${value}`, children: [] };
}
