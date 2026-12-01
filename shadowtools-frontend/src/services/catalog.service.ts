import "server-only";
import { API_ENDPOINTS } from "@/constants";
import { serverGet, serverGetOptional, serverPost } from "@/lib/api-server";
import { BlogDetail, BlogSummary, CategoryDetail, CategorySummary, Paged, Plan, ToolDetail, ToolSummary } from "@/types/catalog";

/* ==========================================================================
   Server-side Catalog & Public Content API Service
   ========================================================================== */

export interface PublicFaqItem {
  id: string;
  pageKey: string;
  question: string;
  answer: string;
  sortOrder: number;
}

export const catalogServerService = {
  getCategories: (revalidate = 60) =>
    serverGet<CategorySummary[]>(API_ENDPOINTS.PUBLIC.CATEGORIES, revalidate),

  getCategoryBySlug: (slug: string) =>
    serverGet<CategoryDetail>(API_ENDPOINTS.PUBLIC.CATEGORY(slug)),

  getAllTools: (pageSize = 100) =>
    serverPost<Paged<ToolSummary>>(API_ENDPOINTS.PUBLIC.TOOLS_ALL, { pageSize, sortBy: "sortOrder" }),

  getToolDetail: (category: string, slug: string) =>
    serverGet<ToolDetail>(API_ENDPOINTS.PUBLIC.TOOL_DETAIL(category, slug)),

  getPopularTools: (limit = 8) =>
    serverGet<ToolSummary[]>(`${API_ENDPOINTS.PUBLIC.TOOLS_POPULAR}?limit=${limit}`),

  getRecentTools: (limit = 8) =>
    serverGet<ToolSummary[]>(`${API_ENDPOINTS.PUBLIC.TOOLS_RECENT}?limit=${limit}`),

  getFeaturedTools: (limit = 4) =>
    serverGet<ToolSummary[]>(`${API_ENDPOINTS.PUBLIC.TOOLS_FEATURED}?limit=${limit}`),

  searchTools: (search: string, pageSize = 60) =>
    serverPost<Paged<ToolSummary>>(API_ENDPOINTS.PUBLIC.TOOLS_ALL, { search, pageSize }, 0),

  getPublicSettings: (revalidate = 120) =>
    serverGetOptional<Record<string, string>>(API_ENDPOINTS.PUBLIC.SETTINGS, {}, revalidate),

  getPublicFaqs: (page: "general" | "pricing" | string) =>
    serverGetOptional<PublicFaqItem[]>(`${API_ENDPOINTS.PUBLIC.FAQS}?page=${encodeURIComponent(page)}`, []),

  getPlans: () =>
    serverGet<Plan[]>(API_ENDPOINTS.PUBLIC.PLANS),

  getBlogPosts: (pageSize = 30, revalidate = 60) =>
    serverGet<Paged<BlogSummary>>(`${API_ENDPOINTS.PUBLIC.BLOG}?pageSize=${pageSize}`, revalidate),

  getBlogPost: (slug: string) =>
    serverGet<BlogDetail>(API_ENDPOINTS.PUBLIC.BLOG_POST(slug)),

  getHomePageData: async () => {
    const [categories, popular, recent, featured, settings] = await Promise.all([
      catalogServerService.getCategories(),
      catalogServerService.getPopularTools(8),
      catalogServerService.getRecentTools(8),
      catalogServerService.getFeaturedTools(4),
      catalogServerService.getPublicSettings(120),
    ]);
    return { categories, popular, recent, featured, settings };
  },
};
