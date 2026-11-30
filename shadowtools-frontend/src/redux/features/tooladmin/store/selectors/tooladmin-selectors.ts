import { createCrudSelectors } from "@/redux/store/crud-factory";
import { createCrudStateHook } from "@/redux/store/crud-factory";
import { BlogSummary, JobResponse, ToolSummary } from "@/types/catalog";
import type { BlogFilters, JobFilters, ToolFilters } from "../slice/tooladmin-slices";

export const adminToolSelectors = createCrudSelectors<ToolSummary, ToolFilters>("adminTools");
export const adminJobSelectors = createCrudSelectors<JobResponse, JobFilters>("adminJobs");
export const adminBlogSelectors = createCrudSelectors<BlogSummary, BlogFilters>("adminBlog");

export const useAdminToolsState = createCrudStateHook(adminToolSelectors);
export const useAdminJobsState = createCrudStateHook(adminJobSelectors);
export const useAdminBlogState = createCrudStateHook(adminBlogSelectors);
