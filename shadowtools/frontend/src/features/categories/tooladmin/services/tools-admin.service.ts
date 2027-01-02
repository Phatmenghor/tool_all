/* Admin tools API: list, update and delete. */
import { axiosClientWithAuth } from "@/utils/axios";
import type { Paged, ToolSummary, ToolTestStatus } from "@/features/categories";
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

/** Saves the owner's "previewed/tested" mark. */
export async function updateAdminToolTestStatus(id: string, status: ToolTestStatus): Promise<{ id: string; testStatus: ToolTestStatus }> {
  return (await axiosClientWithAuth.put(`${API}/${id}/test-status`, { status })).data.data;
}

/** Deletes a tool. */
export async function deleteAdminTool(id: string): Promise<void> {
  await axiosClientWithAuth.delete(`${API}/${id}`);
}
