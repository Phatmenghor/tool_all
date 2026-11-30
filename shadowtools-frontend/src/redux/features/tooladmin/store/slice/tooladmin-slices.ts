/**
 * Slices for the admin tool catalog, job monitor and blog list, all built with the shared CRUD factory.
 */
import { createCrudSlice } from "@/redux/store/crud-factory";
import { BlogSummary, JobResponse, ToolSummary } from "@/types/catalog";
import {
  deleteAdminBlogService,
  fetchAdminBlogService,
  fetchAdminJobsService,
  fetchAdminToolsService,
  updateAdminToolService,
} from "../thunks/tooladmin-thunks";

export interface ToolFilters { search: string; pageNo: number; categorySlug: string; status: string }
export interface JobFilters { search: string; pageNo: number; status: string }
export interface BlogFilters { search: string; pageNo: number }

const toolsSlice = createCrudSlice<ToolSummary, ToolFilters>({
  name: "adminTools",
  initialFilters: { search: "", pageNo: 1, categorySlug: "ALL", status: "ALL" },
  thunks: { fetchAll: fetchAdminToolsService, update: updateAdminToolService },
});

const jobsSlice = createCrudSlice<JobResponse, JobFilters>({
  name: "adminJobs",
  initialFilters: { search: "", pageNo: 1, status: "ALL" },
  thunks: { fetchAll: fetchAdminJobsService },
});

const blogSlice = createCrudSlice<BlogSummary, BlogFilters>({
  name: "adminBlog",
  initialFilters: { search: "", pageNo: 1 },
  thunks: { fetchAll: fetchAdminBlogService, remove: deleteAdminBlogService },
});

export const toolsActions = toolsSlice.actions;
export const jobsActions = jobsSlice.actions;
export const blogActions = blogSlice.actions;
export const adminToolsReducer = toolsSlice.reducer;
export const adminJobsReducer = jobsSlice.reducer;
export const adminBlogReducer = blogSlice.reducer;
