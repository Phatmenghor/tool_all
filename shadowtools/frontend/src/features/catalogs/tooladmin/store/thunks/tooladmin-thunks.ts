/**
 * Admin catalog thunks: tools (all staff-only endpoints).
 */
import { axiosClientWithAuth } from "@/utils/axios";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import { Paged, ToolSummary } from "@/features/catalogs";

export const fetchAdminToolsService = createApiThunk<Paged<ToolSummary>, Record<string, unknown>>(
  "admin/tools/fetchAll",
  async (params) => (await axiosClientWithAuth.post("/api/v1/admin/tools/all", params)).data.data
);

export const updateAdminToolService = createApiThunk<ToolSummary, { id: string; update: Record<string, unknown> }>(
  "admin/tools/update",
  async ({ id, update }) => (await axiosClientWithAuth.put(`/api/v1/admin/tools/${id}`, update)).data.data
);

export const createAdminToolService = createApiThunk<ToolSummary, Record<string, unknown>>(
  "admin/tools/create",
  async (body) => (await axiosClientWithAuth.post("/api/v1/admin/tools", body)).data.data
);

export const deleteAdminToolService = createApiThunk<string, string>(
  "admin/tools/delete",
  async (id) => {
    await axiosClientWithAuth.delete(`/api/v1/admin/tools/${id}`);
    return id;
  }
);
