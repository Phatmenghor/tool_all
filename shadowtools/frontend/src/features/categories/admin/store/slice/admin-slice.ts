/** Redux slice for admin state. */
import { createSlice, isAnyOf } from "@reduxjs/toolkit";
import type { CategoryNode } from "@/features/categories";
import { logout, resetAuthState } from "@/features/auth/store/slice/auth-slice";
import { googleLoginService, loginService, logoutService } from "@/features/auth/store/thunks/auth-thunks";
import {
  AdminDashboard,
  SystemHealth,
  fetchAdminCategoryTreeService,
  fetchAdminDashboardService,
  fetchSystemHealthService,
} from "../thunks/admin-thunks";

interface AdminState {
  dashboard: AdminDashboard | null;
  /** Why the last dashboard read failed; the figures already shown are kept. */
  dashboardError: string | null;
  health: SystemHealth | null;
  healthError: string | null;
  /** Latest requests: a late answer of an older one is dropped. */
  dashboardRequestId: string | null;
  healthRequestId: string | null;
  tree: CategoryNode[];
  /** The request behind `tree` (running or done); null when the next screen must load it. */
  treeRequest: { id: string; owner: string; at: number } | null;
}

const initialState: AdminState = {
  dashboard: null,
  dashboardError: null,
  health: null,
  healthError: null,
  dashboardRequestId: null,
  healthRequestId: null,
  tree: [],
  treeRequest: null,
};

const adminSlice = createSlice({
  name: "admin",
  initialState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchAdminDashboardService.pending, (s, a) => {
      s.dashboardRequestId = a.meta.requestId;
    })
      .addCase(fetchAdminDashboardService.fulfilled, (s, a) => {
        if (s.dashboardRequestId !== a.meta.requestId) return;
        s.dashboard = a.payload;
        s.dashboardError = null;
      })
      .addCase(fetchAdminDashboardService.rejected, (s, a) => {
        if (s.dashboardRequestId !== a.meta.requestId) return;
        s.dashboardError = a.payload as string;
      })
      .addCase(fetchSystemHealthService.pending, (s, a) => {
        s.healthRequestId = a.meta.requestId;
      })
      .addCase(fetchSystemHealthService.fulfilled, (s, a) => {
        if (s.healthRequestId !== a.meta.requestId) return;
        s.health = a.payload;
        s.healthError = null;
      })
      // an old "all up" must not outlive a failed check
      .addCase(fetchSystemHealthService.rejected, (s, a) => {
        if (s.healthRequestId !== a.meta.requestId) return;
        s.health = null;
        s.healthError = a.payload as string;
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
