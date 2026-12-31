/* Admin tools API: list, update and delete. */
import { axiosClientWithAuth } from "@/utils/axios";
import type { Paged, ToolSummary } from "@/features/categories";
import type { ToolPayload, ToolsQuery } from "../store/models/tools-admin";

const API = "/api/v1/admin/tools";

/** Lists tools (any status), filtered and paged on the server. */
export async function fetchAdminTools(body: ToolsQuery): Promise<Paged<ToolSummary>> {
  return (await axiosClientWithAuth.post(`${API}/all`, body)).data.data;
}

/** Updates a tool. */
export async function updateAdminTool(id: string, update: ToolPayload): Promise<ToolSummary> {
  return (await axiosClientWithAuth.put(`${API}/${id}`, update)).data.data;
}

/** Deletes a tool. */
export async function deleteAdminTool(id: string): Promise<void> {
  await axiosClientWithAuth.delete(`${API}/${id}`);
}
