/* Helpers for category paths and tool kinds (generator / analyzer / checker) used by the navigation screens. */
import type { CategoryNode, ToolSummary } from "@/features/categories";

export type ToolKind = "generator" | "analyzer" | "checker" | "other";

const GENERATOR = /(generator|builder|creator|maker|composer|template|snippet|preset)/i;
const CHECKER = /(checker|validator|tester|test\b|verifier|verify|linter|scanner|audit|diagnos|lookup|probe)/i;
const ANALYZER =
  /(analy[sz]er|parser|inspector|viewer|explainer|decoder|reader|detector|calculator|estimator|comparison|diff|report|benchmark|simulator)/i;

/** Rough kind of a tool from its name or slug: lets large lists be filtered without extra backend data. */
export function toolKind(tool: Pick<ToolSummary, "name" | "slug">): ToolKind {
  const text = `${tool.name} ${tool.slug.replace(/-/g, " ")}`;
  if (GENERATOR.test(text)) return "generator";
  if (CHECKER.test(text)) return "checker";
  if (ANALYZER.test(text)) return "analyzer";
  return "other";
}

/** Path of the subcategory a tool lives in (falls back to its category), used for back links. */
export function toolBackPath(tool: Pick<ToolSummary, "path" | "categorySlug" | "subcategorySlug">): string {
  if (tool.path) return tool.path.split("/").slice(0, 2).join("/");
  return tool.subcategorySlug ? `${tool.categorySlug}/${tool.subcategorySlug}` : tool.categorySlug;
}

/** Finds a node of the tree by its path ("a/b/c"). */
export function findNode(tree: readonly CategoryNode[], path: string): CategoryNode | undefined {
  const parts = path.split("/").filter(Boolean);
  let level: readonly CategoryNode[] = tree;
  let found: CategoryNode | undefined;
  for (const slug of parts) {
    found = level.find((n) => n.slug === slug);
    if (!found) return undefined;
    level = found.children;
  }
  return found;
}

/** Keeps the nodes whose name matches (with their children) and the ancestors of deeper matches. */
export function filterTree(tree: readonly CategoryNode[], query: string): CategoryNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...tree];
  const walk = (nodes: readonly CategoryNode[]): CategoryNode[] =>
    nodes.flatMap((n) => {
      const kids = walk(n.children);
      if (n.name.toLowerCase().includes(q)) return [n];
      return kids.length ? [{ ...n, children: kids }] : [];
    });
  return walk(tree);
}
