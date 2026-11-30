/**
 * Admin catalog thunks: tool list/update, job monitor, blog posts (all staff-only endpoints).
 */
import { axiosClientWithAuth } from "@/utils/axios";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import { BlogDetail, BlogSummary, JobResponse, Paged, ToolSummary } from "@/types/catalog";

export const fetchAdminToolsService = createApiThunk<Paged<ToolSummary>, Record<string, unknown>>(
  "admin/tools/fetchAll",
  async (params) => (await axiosClientWithAuth.post("/api/v1/admin/tools/all", params)).data.data
);

export const updateAdminToolService = createApiThunk<ToolSummary, { id: string; update: Record<string, unknown> }>(
  "admin/tools/update",
  async ({ id, update }) => (await axiosClientWithAuth.put(`/api/v1/admin/tools/${id}`, update)).data.data
);

export const fetchAdminJobsService = createApiThunk<Paged<JobResponse>, Record<string, unknown>>(
  "admin/jobs/fetchAll",
  async (params) => (await axiosClientWithAuth.post("/api/v1/admin/jobs/all", params)).data.data
);

export const fetchAdminBlogService = createApiThunk<Paged<BlogSummary>, Record<string, unknown>>(
  "admin/blog/fetchAll",
  async (params) => (await axiosClientWithAuth.post("/api/v1/admin/blog/all", params)).data.data
);

export const fetchAdminBlogPostService = createApiThunk<BlogDetail, string>(
  "admin/blog/fetchById",
  async (id) => (await axiosClientWithAuth.get(`/api/v1/admin/blog/${id}`)).data.data
);

export const createAdminBlogService = createApiThunk<BlogDetail, Record<string, unknown>>(
  "admin/blog/create",
  async (body) => (await axiosClientWithAuth.post("/api/v1/admin/blog", body)).data.data
);

export const updateAdminBlogService = createApiThunk<BlogDetail, { id: string; body: Record<string, unknown> }>(
  "admin/blog/update",
  async ({ id, body }) => (await axiosClientWithAuth.put(`/api/v1/admin/blog/${id}`, body)).data.data
);

export const deleteAdminBlogService = createApiThunk<BlogSummary, string>("admin/blog/delete", async (id) => {
  await axiosClientWithAuth.delete(`/api/v1/admin/blog/${id}`);
  return { id } as BlogSummary;
});
