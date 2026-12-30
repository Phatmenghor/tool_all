/* Admin tools API: update and delete (the list comes from testing.service). */
import { axiosClientWithAuth } from "@/utils/axios";
import type { ToolSummary } from "@/features/categories";
import type { ToolPayload } from "../store/models/tools-admin";

const API = "/api/v1/admin/tools";

/** Updates a tool. */
export async function updateAdminTool(id: string, update: ToolPayload): Promise<ToolSummary> {
  return (await axiosClientWithAuth.put(`${API}/${id}`, update)).data.data;
}

/** Deletes a tool. */
export async function deleteAdminTool(id: string): Promise<void> {
  await axiosClientWithAuth.delete(`${API}/${id}`);
}
