import { createSlice } from "@reduxjs/toolkit";
import { CategorySummary, Plan } from "@/types/catalog";
import {
  AdminDashboard,
  SiteSetting,
  fetchAdminCategoriesService,
  fetchAdminDashboardService,
  fetchAdminPlansService,
  fetchAdminSettingsService,
  updateAdminCategoryService,
  updateAdminPlanService,
  updateAdminSettingService,
} from "../thunks/admin-thunks";

interface AdminState {
  dashboard: AdminDashboard | null;
  isDashboardLoading: boolean;
  categories: CategorySummary[];
  plans: Plan[];
  settings: SiteSetting[];
  error: string | null;
}

const initialState: AdminState = { dashboard: null, isDashboardLoading: true, categories: [], plans: [], settings: [], error: null };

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
      .addCase(fetchAdminPlansService.fulfilled, (s, a) => {
        s.plans = a.payload;
      })
      .addCase(updateAdminPlanService.fulfilled, (s, a) => {
        s.plans = s.plans.map((p) => (p.code === a.payload.code ? a.payload : p));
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
