/* Non-list admin data: dashboard figures and the category tree (thunks over the admin services). */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import type { CategoryNode } from "@/features/categories";
import { fetchAdminCategoryTree } from "../../services/categories-admin.service";
import { fetchAdminDashboard } from "../../services/dashboard.service";
import type { AdminDashboard } from "../models/dashboard";

export type { AdminDashboard };

export const fetchAdminDashboardService = createApiThunk<AdminDashboard, void>("admin/dashboard", fetchAdminDashboard);

export const fetchAdminCategoryTreeService = createApiThunk<CategoryNode[], void>("admin/categories/tree", fetchAdminCategoryTree);
