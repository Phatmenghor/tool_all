/* Admin tools (staff-only endpoints): Redux thunks over the tools admin service. */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import type { Paged, ToolSummary } from "@/features/categories";
import { deleteAdminTool, updateAdminTool } from "../../services/tools-admin.service";
import { fetchTestingTools } from "../../testing/testing.service";
import type { ToolPayload, ToolsQuery } from "../models/tools-admin";

export const fetchAdminToolsService = createApiThunk<Paged<ToolSummary>, ToolsQuery>("admin/tools/fetchAll", fetchTestingTools);

export const updateAdminToolService = createApiThunk<ToolSummary, { id: string; update: ToolPayload }>(
  "admin/tools/update",
  ({ id, update }) => updateAdminTool(id, update),
);

export const deleteAdminToolService = createApiThunk<string, string>("admin/tools/delete", async (id) => {
  await deleteAdminTool(id);
  return id;
});
