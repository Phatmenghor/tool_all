/**
 * Non-list admin data: dashboard figures, categories, plans, site settings.
 */
import { axiosClientWithAuth } from "@/utils/axios";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import { CategorySummary, Plan } from "@/types/catalog";

export interface AdminDashboard {
  users: number;
  jobsLast24h: number;
  jobsByStatus7d: Record<string, number>;
  topTools7d: { tool: string; jobs: number }[];
  toolsByStatus: Record<string, number>;
  workerTools: Record<string, boolean>;
  workerReachable: boolean;
}

export interface SiteSetting { id: string; key: string; value: string | null; description?: string }

export const fetchAdminDashboardService = createApiThunk<AdminDashboard, void>(
  "admin/dashboard",
  async () => (await axiosClientWithAuth.get("/api/v1/admin/dashboard")).data.data
);

export const fetchAdminCategoriesService = createApiThunk<CategorySummary[], void>(
  "admin/categories",
  async () => (await axiosClientWithAuth.get("/api/v1/admin/categories")).data.data
);

export const updateAdminCategoryService = createApiThunk<CategorySummary, { id: string; update: Record<string, unknown> }>(
  "admin/categories/update",
  async ({ id, update }) => (await axiosClientWithAuth.put(`/api/v1/admin/categories/${id}`, update)).data.data
);

export const fetchAdminPlansService = createApiThunk<Plan[], void>(
  "admin/plans",
  async () => (await axiosClientWithAuth.get("/api/v1/admin/plans")).data.data
);

export const updateAdminPlanService = createApiThunk<Plan, { code: string; update: Record<string, unknown> }>(
  "admin/plans/update",
  async ({ code, update }) => (await axiosClientWithAuth.put(`/api/v1/admin/plans/${code}`, update)).data.data
);

export const grantPlanService = createApiThunk<unknown, { userId: string; plan: string; months: number }>(
  "admin/plans/grant",
  async (body) => (await axiosClientWithAuth.post("/api/v1/admin/subscriptions/grant", body)).data.data
);

export const fetchAdminSettingsService = createApiThunk<SiteSetting[], void>(
  "admin/settings",
  async () => (await axiosClientWithAuth.get("/api/v1/admin/settings")).data.data
);

export const updateAdminSettingService = createApiThunk<SiteSetting, { key: string; value: string }>(
  "admin/settings/update",
  async ({ key, value }) => (await axiosClientWithAuth.put(`/api/v1/admin/settings/${key}`, { value })).data.data
);
