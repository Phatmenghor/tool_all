/* Non-list admin data: dashboard figures and the category tree (thunks over the admin services). */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import type { CategoryNode } from "@/features/categories";
import { fetchAdminCategoryTree } from "../../services/categories-admin.service";
import { fetchAdminDashboard } from "../../services/dashboard.service";
import type { AdminDashboard } from "../models/dashboard";

export type { AdminDashboard };

export const fetchAdminDashboardService = createApiThunk<AdminDashboard, void>("admin/dashboard", fetchAdminDashboard);

/** The argument is the id of the signed-in user the tree is loaded for. Screens load it through useAdminCategoryTree. */
export const fetchAdminCategoryTreeService = createApiThunk<CategoryNode[], string>("admin/categories/tree", () =>
  fetchAdminCategoryTree(),
);
