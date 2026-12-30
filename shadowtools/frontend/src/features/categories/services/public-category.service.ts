/* Public category API (no sign-in, body-based POST): tree, flat list, node page data, redirects and the tools search. */
import { axiosClient } from "@/utils/axios";
import { API_ENDPOINTS } from "@/constants/api/endpoints";
import type { CategoryNode, CategoryNodeData, CategoryNodeRequest, CategorySummary, Paged, ToolSummary } from "@/features/categories";
import type { CategoryListBody, ToolSearchBody } from "../store/models/public-category";

const withLocale = (locale?: string, signal?: AbortSignal) =>
  locale || signal ? { ...(locale ? { params: { locale } } : {}), ...(signal ? { signal } : {}) } : undefined;

/** One page of tools matching the search body, localized with `locale`. */
export async function searchPublicTools(body: ToolSearchBody, locale?: string, signal?: AbortSignal): Promise<Paged<ToolSummary>> {
  const res = await axiosClient.post<{ data: Paged<ToolSummary> }>(API_ENDPOINTS.PUBLIC.TOOLS_ALL, body, withLocale(locale, signal));
  return res.data.data;
}

/** The whole active tree (categories -> subcategories -> groups) with counts. */
export async function fetchCategoryTree(locale?: string): Promise<CategoryNode[]> {
  const res = await axiosClient.post<{ data: CategoryNode[] }>(API_ENDPOINTS.PUBLIC.CATEGORIES_TREE, {}, withLocale(locale));
  return res.data.data ?? [];
}

/** Flat list of nodes, filterable by level, parent and search. */
export async function fetchPublicCategories(body: CategoryListBody = {}, locale?: string): Promise<CategorySummary[]> {
  const res = await axiosClient.post<{ data: CategorySummary[] }>(API_ENDPOINTS.PUBLIC.CATEGORIES_LIST, body, withLocale(locale));
  return res.data.data ?? [];
}

/** Page data of one node (category, subcategory or group) with its tools. */
export async function fetchCategoryNode(body: CategoryNodeRequest, locale?: string, signal?: AbortSignal): Promise<CategoryNodeData> {
  const res = await axiosClient.post<{ data: CategoryNodeData }>(API_ENDPOINTS.PUBLIC.CATEGORIES_NODE, body, withLocale(locale, signal));
  return res.data.data;
}

/** Every tool of a node: walks the pages (up to 5 x 100) so grouped views show all of them. */
export async function fetchAllNodeTools(
  body: Omit<CategoryNodeRequest, "pageNo" | "pageSize">,
  locale?: string,
): Promise<CategoryNodeData> {
  const first = await fetchCategoryNode({ ...body, pageNo: 1, pageSize: 100 }, locale);
  let content = first.tools.content;
  for (let page = 2; page <= Math.min(first.tools.totalPages, 5); page += 1) {
    const next = await fetchCategoryNode({ ...body, pageNo: page, pageSize: 100 }, locale);
    content = content.concat(next.tools.content);
  }
  return { ...first, tools: { ...first.tools, content } };
}
