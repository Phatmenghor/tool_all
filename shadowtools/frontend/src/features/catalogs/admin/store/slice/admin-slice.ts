/** Redux slice for admin state. */
import { createSlice } from "@reduxjs/toolkit";
import { CatalogSummary } from "@/features/catalogs";
import {
  AdminDashboard,
  SiteSetting,
  createAdminCatalogService,
  createAdminSettingService,
  deleteAdminCatalogService,
  deleteAdminSettingService,
  fetchAdminCatalogsService,
  fetchAdminDashboardService,
  fetchAdminSettingsService,
  updateAdminCatalogService,
  updateAdminSettingService,
} from "../thunks/admin-thunks";

interface AdminState {
  dashboard: AdminDashboard | null;
  isDashboardLoading: boolean;
  catalogs: CatalogSummary[];
  settings: SiteSetting[];
  error: string | null;
}

const initialState: AdminState = { dashboard: null, isDashboardLoading: true, catalogs: [], settings: [], error: null };

const adminSlice = createSlice({
  name: "admin",
  initialState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchAdminDashboardService.pending, (s) => {
      s.isDashboardLoading = true;
    })
      .addCase(fetchAdminDashboardService.fulfilled, (s, a) => {
        s.isDashboardLoading = false;
        s.dashboard = a.payload;
      })
      .addCase(fetchAdminDashboardService.rejected, (s, a) => {
        s.isDashboardLoading = false;
        s.error = a.payload as string;
      })
      .addCase(fetchAdminCatalogsService.fulfilled, (s, a) => {
        s.catalogs = a.payload;
      })
      .addCase(updateAdminCatalogService.fulfilled, (s, a) => {
        s.catalogs = s.catalogs.map((c) => (c.id === a.payload.id ? a.payload : c));
      })
      .addCase(createAdminCatalogService.fulfilled, (s, a) => {
        s.catalogs = [...s.catalogs, a.payload];
      })
      .addCase(deleteAdminCatalogService.fulfilled, (s, a) => {
        s.catalogs = s.catalogs.filter((c) => c.id !== a.payload);
      })
      .addCase(createAdminSettingService.fulfilled, (s, a) => {
        s.settings = [...s.settings, a.payload];
      })
      .addCase(deleteAdminSettingService.fulfilled, (s, a) => {
        s.settings = s.settings.filter((x) => x.key !== a.payload);
      })
      .addCase(fetchAdminSettingsService.fulfilled, (s, a) => {
        s.settings = a.payload;
      })
      .addCase(updateAdminSettingService.fulfilled, (s, a) => {
        s.settings = s.settings.map((x) => (x.key === a.payload.key ? a.payload : x));
      });
  },
});

export default adminSlice.reducer;
