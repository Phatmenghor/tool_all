/* Non-list admin data: dashboard figures, the category tree, site settings (thunks over the admin services). */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import type { CategoryNode } from "@/features/categories";
import { fetchAdminCategoryTree } from "../../services/categories-admin.service";
import { fetchAdminDashboard } from "../../services/dashboard.service";
import { createSetting, deleteSetting, fetchSettings, updateSetting } from "../../services/settings.service";
import type { AdminDashboard } from "../models/dashboard";
import type { SettingPayload, SiteSetting } from "../models/settings";

export type { AdminDashboard, SiteSetting };

export const fetchAdminDashboardService = createApiThunk<AdminDashboard, void>("admin/dashboard", fetchAdminDashboard);

export const fetchAdminCategoryTreeService = createApiThunk<CategoryNode[], void>("admin/categories/tree", fetchAdminCategoryTree);

export const fetchAdminSettingsService = createApiThunk<SiteSetting[], void>("admin/settings", fetchSettings);

export const updateAdminSettingService = createApiThunk<SiteSetting, { key: string; value: string; description?: string }>(
  "admin/settings/update",
  updateSetting,
);

export const createAdminSettingService = createApiThunk<SiteSetting, SettingPayload>("admin/settings/create", createSetting);

export const deleteAdminSettingService = createApiThunk<string, string>("admin/settings/delete", async (key) => {
  await deleteSetting(key);
  return key;
});
