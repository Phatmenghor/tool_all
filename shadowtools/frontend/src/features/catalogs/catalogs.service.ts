/** API service functions for catalogs. */
import "server-only";
import { API_ENDPOINTS } from "@/constants";
import { serverGet, serverGetOptional, serverPost } from "@/lib/api-server";
import { CatalogSummary, Paged, ToolDetail, ToolSummary } from "@/features/catalogs";

/* ==========================================================================
   Server-side Catalog & Public Content API Service
   ========================================================================== */

export const catalogServerService = {
  getCatalogs: (revalidate = 60) =>
    serverGet<CatalogSummary[]>(API_ENDPOINTS.PUBLIC.CATALOGS, revalidate),

  getAllTools: (pageSize = 100) =>
    serverPost<Paged<ToolSummary>>(API_ENDPOINTS.PUBLIC.TOOLS_ALL, { pageSize, sortBy: "sortOrder" }),

  getToolDetail: (slug: string) =>
    serverGet<ToolDetail>(API_ENDPOINTS.PUBLIC.TOOL_DETAIL(slug)),

  getPopularTools: (limit = 8) =>
    serverGet<ToolSummary[]>(`${API_ENDPOINTS.PUBLIC.TOOLS_POPULAR}?limit=${limit}`),

  getRecentTools: (limit = 8) =>
    serverGet<ToolSummary[]>(`${API_ENDPOINTS.PUBLIC.TOOLS_RECENT}?limit=${limit}`),

  searchTools: (search: string, pageSize = 60) =>
    serverPost<Paged<ToolSummary>>(API_ENDPOINTS.PUBLIC.TOOLS_ALL, { search, pageSize }, 0),

  getPublicSettings: (revalidate = 120) =>
    serverGetOptional<Record<string, string>>(API_ENDPOINTS.PUBLIC.SETTINGS, {}, revalidate),

  getHomePageData: async () => {
    const [catalogs, popular, all, settings] = await Promise.all([
      catalogServerService.getCatalogs(),
      catalogServerService.getPopularTools(8),
      catalogServerService.getAllTools(100),
      catalogServerService.getPublicSettings(120),
    ]);
    return { catalogs, popular, all: all.content, settings };
  },
};
