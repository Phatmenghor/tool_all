/* Helpers over the admin tree: flat lists for pickers. */
import type { CategoryNode } from "@/features/categories";

/** Subcategories of every category (level 1), each labelled "Category / Subcategory". */
export function subcategoryOptions(tree: readonly CategoryNode[]): { value: string; label: string; node: CategoryNode }[] {
  return tree.flatMap((c) => c.children.map((s) => ({ value: s.id, label: `${c.name} / ${s.name}`, node: s })));
}
