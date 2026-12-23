/* Non-list admin data: dashboard figures, catalogs, site settings (thunks over the admin services). */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import type { CatalogSummary } from "@/features/catalogs";
import { createCatalog, deleteCatalog, fetchCatalogs, updateCatalog } from "../../services/catalogs-admin.service";
import { fetchAdminDashboard } from "../../services/dashboard.service";
import { createSetting, deleteSetting, fetchSettings, updateSetting } from "../../services/settings.service";
import type { CatalogPayload } from "../models/catalog-payload";
import type { AdminDashboard } from "../models/dashboard";
import type { SettingPayload, SiteSetting } from "../models/settings";

export type { AdminDashboard, SiteSetting };

export const fetchAdminDashboardService = createApiThunk<AdminDashboard, void>("admin/dashboard", fetchAdminDashboard);

export const fetchAdminCatalogsService = createApiThunk<CatalogSummary[], void>("admin/catalogs", fetchCatalogs);

export const updateAdminCatalogService = createApiThunk<CatalogSummary, { id: string; update: CatalogPayload }>(
  "admin/catalogs/update",
  ({ id, update }) => updateCatalog(id, update),
);

export const fetchAdminSettingsService = createApiThunk<SiteSetting[], void>("admin/settings", fetchSettings);

export const updateAdminSettingService = createApiThunk<SiteSetting, { key: string; value: string; description?: string }>(
  "admin/settings/update",
  updateSetting,
);

export const createAdminCatalogService = createApiThunk<CatalogSummary, CatalogPayload>("admin/catalogs/create", createCatalog);

export const deleteAdminCatalogService = createApiThunk<string, string>("admin/catalogs/delete", async (id) => {
  await deleteCatalog(id);
  return id;
});

export const createAdminSettingService = createApiThunk<SiteSetting, SettingPayload>("admin/settings/create", createSetting);

export const deleteAdminSettingService = createApiThunk<string, string>("admin/settings/delete", async (key) => {
  await deleteSetting(key);
  return key;
});
