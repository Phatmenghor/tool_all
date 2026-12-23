/** Redux slice for admin state. */
import { createSlice } from "@reduxjs/toolkit";
import type { CategoryNode } from "@/features/categories";
import {
  AdminDashboard,
  SiteSetting,
  createAdminSettingService,
  deleteAdminSettingService,
  fetchAdminCategoryTreeService,
  fetchAdminDashboardService,
  fetchAdminSettingsService,
  updateAdminSettingService,
} from "../thunks/admin-thunks";

interface AdminState {
  dashboard: AdminDashboard | null;
  isDashboardLoading: boolean;
  tree: CategoryNode[];
  settings: SiteSetting[];
  error: string | null;
}

const initialState: AdminState = { dashboard: null, isDashboardLoading: true, tree: [], settings: [], error: null };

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
      .addCase(fetchAdminCategoryTreeService.fulfilled, (s, a) => {
        s.tree = a.payload;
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
