/** Redux slice for admin state. */
import { createSlice } from "@reduxjs/toolkit";
import type { CategoryNode } from "@/features/categories";
import { AdminDashboard, fetchAdminCategoryTreeService, fetchAdminDashboardService } from "../thunks/admin-thunks";

interface AdminState {
  dashboard: AdminDashboard | null;
  isDashboardLoading: boolean;
  tree: CategoryNode[];
  error: string | null;
}

const initialState: AdminState = { dashboard: null, isDashboardLoading: true, tree: [], error: null };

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
      });
  },
});

export default adminSlice.reducer;
