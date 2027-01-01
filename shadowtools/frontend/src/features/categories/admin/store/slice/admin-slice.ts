/** Redux slice for admin state. */
import { createSlice, isAnyOf } from "@reduxjs/toolkit";
import type { CategoryNode } from "@/features/categories";
import { logout, resetAuthState } from "@/features/auth/store/slice/auth-slice";
import { googleLoginService, loginService, logoutService } from "@/features/auth/store/thunks/auth-thunks";
import { AdminDashboard, fetchAdminCategoryTreeService, fetchAdminDashboardService } from "../thunks/admin-thunks";

interface AdminState {
  dashboard: AdminDashboard | null;
  isDashboardLoading: boolean;
  tree: CategoryNode[];
  /** The request behind `tree` (running or done); null when the next screen must load it. */
  treeRequest: { id: string; owner: string; at: number } | null;
  error: string | null;
}

const initialState: AdminState = { dashboard: null, isDashboardLoading: true, tree: [], treeRequest: null, error: null };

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
      .addCase(fetchAdminCategoryTreeService.pending, (s, a) => {
        if (s.treeRequest && s.treeRequest.owner !== a.meta.arg) s.tree = [];
        s.treeRequest = { id: a.meta.requestId, owner: a.meta.arg, at: Date.now() };
      })
      // only the latest request counts: an older or signed-out answer is dropped
      .addCase(fetchAdminCategoryTreeService.fulfilled, (s, a) => {
        if (s.treeRequest?.id === a.meta.requestId) s.tree = a.payload;
      })
      .addCase(fetchAdminCategoryTreeService.rejected, (s, a) => {
        if (s.treeRequest?.id === a.meta.requestId) s.treeRequest = null;
      })
      .addMatcher(
        isAnyOf(
          logout,
          resetAuthState,
          logoutService.fulfilled,
          logoutService.rejected,
          loginService.fulfilled,
          googleLoginService.fulfilled,
        ),
        (s) => {
          s.tree = [];
          s.treeRequest = null;
        },
      );
  },
});

export default adminSlice.reducer;
