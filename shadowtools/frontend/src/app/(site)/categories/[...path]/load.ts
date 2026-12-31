/* Node lookup shared by the page and by the layout that decides the response status. */
import { notFound, permanentRedirect } from "next/navigation";
import { categoryServerService } from "@/features/categories/categories.service";
import type { CategoryNodeData } from "@/features/categories";

const VALID = /^[a-z0-9-]+$/;

/** Loads the node, or null when the API says 404 (any other failure throws to the error page). */
export async function loadNode(path: string[]): Promise<CategoryNodeData | null> {
  if (path.length > 2 || !path.every((s) => VALID.test(s))) return null;
  try {
    return await categoryServerService.getNode({ path, pageNo: 1, pageSize: path.length > 1 ? 100 : 24 });
  } catch (e) {
    if (e instanceof Error && e.message.includes("Backend 404")) return null;
    throw e;
  }
}

/** Old top-level slugs live on: /categories/json-tools -> /categories/developer-tools/json-tools (308). */
export async function redirectOldSlug(path: string[]): Promise<never> {
  const hit = (await categoryServerService.getRedirects()).find((r) => r.oldSlug === path[0]);
  if (hit && hit.path !== path[0]) permanentRedirect(`/categories/${[hit.path, ...path.slice(1)].join("/")}`);
  // the old third level (groups) is gone: its links lead to the subcategory
  if (path.length === 3 && path.every((s) => VALID.test(s))) permanentRedirect(`/categories/${path.slice(0, 2).join("/")}`);
  notFound();
}
