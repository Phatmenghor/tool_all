/* Helpers over the admin tree: flat lists for pickers, sibling lookup for reorder. */
import type { CategoryNode } from "@/features/categories";

/** Subcategories of every category (level 1), each labelled "Category / Subcategory". */
export function subcategoryOptions(tree: readonly CategoryNode[]): { value: string; label: string; node: CategoryNode }[] {
  return tree.flatMap((c) => c.children.map((s) => ({ value: s.id, label: `${c.name} / ${s.name}`, node: s })));
}

/** The nodes that share a parent with `id` (top-level categories when it has none). */
export function siblingsOf(tree: readonly CategoryNode[], id: string): CategoryNode[] {
  if (tree.some((n) => n.id === id)) return [...tree];
  for (const n of tree) {
    const hit = siblingsOf(n.children, id);
    if (hit.length) return hit;
  }
  return [];
}

/** Every node of a subtree id (used to forbid moving a node into itself). */
function subtreeIds(node: CategoryNode): Set<string> {
  const ids = new Set<string>([node.id]);
  for (const c of node.children) for (const id of subtreeIds(c)) ids.add(id);
  return ids;
}

/** Valid new parents for a node: depth rules (a category has no parent, a subcategory sits in a category, a group in a subcategory). */
export function moveTargets(tree: readonly CategoryNode[], node: CategoryNode): { value: string; label: string }[] {
  const banned = subtreeIds(node);
  if (node.level === 1) return tree.filter((c) => !banned.has(c.id)).map((c) => ({ value: c.id, label: c.name }));
  if (node.level === 2)
    return subcategoryOptions(tree)
      .filter((o) => !banned.has(o.value))
      .map(({ value, label }) => ({ value, label }));
  return [];
}
