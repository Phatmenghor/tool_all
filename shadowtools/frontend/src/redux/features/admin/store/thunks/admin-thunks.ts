/**
 * Non-list admin data: dashboard figures, categories, site settings.
 */
import { axiosClientWithAuth } from "@/utils/axios";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import { CategorySummary } from "@/types/catalog";

export interface AdminDashboard {
  users: number;
  usersLast30d: number;
  jobsLast24h: number;
  jobsByStatus7d: Record<string, number>;
  topTools7d: { tool: string; jobs: number }[];
  toolsByStatus: Record<string, number>;
  workerTools: Record<string, boolean>;
  workerReachable: boolean;
  jobsDaily14d: { date: string; completed: number; failed: number; other: number }[];
  signupsDaily30d: { date: string; count: number }[];
  feedbackDaily30d: { date: string; count: number }[];
  avgDurationMs7d: number | null;
  inputBytes7d: number;
  inputFiles7d: number;
  feedback: { total: number; unread: number; pending: number; avgRating: number | null };
}

export interface SiteSetting {
  id: string;
  key: string;
  value: string | null;
  description?: string;
  createdAt?: string | null;
  updatedAt?: string | null;
  createdBy?: string | null;
  updatedBy?: string | null;
}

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

export const fetchAdminSettingsService = createApiThunk<SiteSetting[], void>(
  "admin/settings",
  async () => (await axiosClientWithAuth.get("/api/v1/admin/settings")).data.data
);

export const updateAdminSettingService = createApiThunk<SiteSetting, { key: string; value: string; description?: string }>(
  "admin/settings/update",
  async ({ key, value, description }) => (await axiosClientWithAuth.put(`/api/v1/admin/settings/${key}`, { value, description })).data.data
);

export const createAdminCategoryService = createApiThunk<CategorySummary, Record<string, unknown>>(
  "admin/categories/create",
  async (body) => (await axiosClientWithAuth.post("/api/v1/admin/categories", body)).data.data
);

export const deleteAdminCategoryService = createApiThunk<string, string>(
  "admin/categories/delete",
  async (id) => {
    await axiosClientWithAuth.delete(`/api/v1/admin/categories/${id}`);
    return id;
  }
);

export const createAdminSettingService = createApiThunk<SiteSetting, { key: string; value: string; description: string }>(
  "admin/settings/create",
  async (body) => (await axiosClientWithAuth.post("/api/v1/admin/settings", body)).data.data
);

export const deleteAdminSettingService = createApiThunk<string, string>(
  "admin/settings/delete",
  async (key) => {
    await axiosClientWithAuth.delete(`/api/v1/admin/settings/${key}`);
    return key;
  }
);
