/* Non-list admin data: dashboard figures, system health and the category tree (thunks over the admin services). */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import type { CategoryNode } from "@/features/categories";
import { fetchAdminCategoryTree } from "../../services/categories-admin.service";
import { fetchAdminDashboard, fetchSystemHealth } from "../../services/dashboard.service";
import type { AdminDashboard, SystemHealth } from "../models/dashboard";

export type { AdminDashboard, SystemHealth };

export const fetchAdminDashboardService = createApiThunk<AdminDashboard, void>("admin/dashboard", fetchAdminDashboard);

export const fetchSystemHealthService = createApiThunk<SystemHealth, void>("admin/dashboard/health", fetchSystemHealth);

/** The argument is the id of the signed-in user the tree is loaded for. Screens load it through useAdminCategoryTree. */
export const fetchAdminCategoryTreeService = createApiThunk<CategoryNode[], string>("admin/categories/tree", () =>
  fetchAdminCategoryTree(),
);
