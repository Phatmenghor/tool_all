/** Server-side category and public content API service (SSR, metadata, sitemap). */
import "server-only";
import { API_ENDPOINTS } from "@/constants";
import { serverGet, serverGetOptional, serverPost } from "@/lib/api-server";
import type {
  CategoryNode,
  CategoryNodeData,
  CategoryNodeRequest,
  CategoryRedirect,
  Paged,
  ToolDetail,
  ToolSummary,
} from "@/features/categories";

export const categoryServerService = {
  /** Active tree with counts; empty on failure so the home page still renders. */
  getTree: (revalidate = 60) => serverPost<CategoryNode[]>(API_ENDPOINTS.PUBLIC.CATEGORIES_TREE, {}, revalidate),

  /** One node page (404 from the API is a thrown error; callers map it to notFound). */
  getNode: (body: CategoryNodeRequest, revalidate = 30) =>
    serverPost<CategoryNodeData>(API_ENDPOINTS.PUBLIC.CATEGORIES_NODE, body, revalidate),

  getRedirects: async (revalidate = 300): Promise<CategoryRedirect[]> => {
    try {
      return await serverPost<CategoryRedirect[]>(API_ENDPOINTS.PUBLIC.CATEGORIES_REDIRECTS, {}, revalidate);
    } catch {
      return [];
    }
  },

  getAllTools: (pageSize = 100) => serverPost<Paged<ToolSummary>>(API_ENDPOINTS.PUBLIC.TOOLS_ALL, { pageSize, sortBy: "sortOrder" }),

  getFeaturedTools: (pageSize = 8) => serverPost<Paged<ToolSummary>>(API_ENDPOINTS.PUBLIC.TOOLS_ALL, { pageSize, featured: true }),

  getToolDetail: (slug: string) => serverGet<ToolDetail>(API_ENDPOINTS.PUBLIC.TOOL_DETAIL(slug)),

  getPopularTools: (limit = 8) => serverGet<ToolSummary[]>(`${API_ENDPOINTS.PUBLIC.TOOLS_POPULAR}?limit=${limit}`),

  getRecentTools: (limit = 8) => serverGet<ToolSummary[]>(`${API_ENDPOINTS.PUBLIC.TOOLS_RECENT}?limit=${limit}`),

  searchTools: (search: string, pageSize = 60) => serverPost<Paged<ToolSummary>>(API_ENDPOINTS.PUBLIC.TOOLS_ALL, { search, pageSize }, 0),

  getPublicSettings: (revalidate = 120) => serverGetOptional<Record<string, string>>(API_ENDPOINTS.PUBLIC.SETTINGS, {}, revalidate),

  getHomePageData: async () => {
    const [tree, popular, all, featured, settings] = await Promise.all([
      categoryServerService.getTree().catch(() => [] as CategoryNode[]),
      categoryServerService.getPopularTools(8),
      categoryServerService.getAllTools(100),
      categoryServerService.getFeaturedTools(8).catch(() => ({ content: [] as ToolSummary[] })),
      categoryServerService.getPublicSettings(120),
    ]);
    return { tree, popular, all: all.content, featured: featured.content, settings };
  },
};
