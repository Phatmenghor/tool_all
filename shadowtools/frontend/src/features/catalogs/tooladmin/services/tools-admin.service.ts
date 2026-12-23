/* Admin tools API: list, create, update, delete. */
import { axiosClientWithAuth } from "@/utils/axios";
import type { Paged, ToolSummary } from "@/features/catalogs";
import type { ToolPayload, ToolsQuery } from "../store/models/tools-admin";

const API = "/api/v1/admin/tools";

/** One page of tools for the admin list. */
export async function fetchAdminTools(params: ToolsQuery): Promise<Paged<ToolSummary>> {
  return (await axiosClientWithAuth.post(`${API}/all`, params)).data.data;
}

/** Updates a tool. */
export async function updateAdminTool(id: string, update: ToolPayload): Promise<ToolSummary> {
  return (await axiosClientWithAuth.put(`${API}/${id}`, update)).data.data;
}

/** Creates a tool. */
export async function createAdminTool(body: ToolPayload): Promise<ToolSummary> {
  return (await axiosClientWithAuth.post(API, body)).data.data;
}

/** Deletes a tool. */
export async function deleteAdminTool(id: string): Promise<void> {
  await axiosClientWithAuth.delete(`${API}/${id}`);
}
