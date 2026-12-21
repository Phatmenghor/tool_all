import { createSlice } from "@reduxjs/toolkit";
import { CategorySummary } from "@/types/catalog";
import {
  AdminDashboard,
  SiteSetting,
  createAdminCategoryService,
  createAdminSettingService,
  deleteAdminCategoryService,
  deleteAdminSettingService,
  fetchAdminCategoriesService,
  fetchAdminDashboardService,
  fetchAdminSettingsService,
  updateAdminCategoryService,
  updateAdminSettingService,
} from "../thunks/admin-thunks";

interface AdminState {
  dashboard: AdminDashboard | null;
  isDashboardLoading: boolean;
  categories: CategorySummary[];
  settings: SiteSetting[];
  error: string | null;
}

const initialState: AdminState = { dashboard: null, isDashboardLoading: true, categories: [], settings: [], error: null };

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
      .addCase(fetchAdminCategoriesService.fulfilled, (s, a) => {
        s.categories = a.payload;
      })
      .addCase(updateAdminCategoryService.fulfilled, (s, a) => {
        s.categories = s.categories.map((c) => (c.id === a.payload.id ? a.payload : c));
      })
      .addCase(createAdminCategoryService.fulfilled, (s, a) => {
        s.categories = [...s.categories, a.payload];
      })
      .addCase(deleteAdminCategoryService.fulfilled, (s, a) => {
        s.categories = s.categories.filter((c) => c.id !== a.payload);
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
