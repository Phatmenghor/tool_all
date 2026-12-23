/* Admin tools (staff-only endpoints): Redux thunks over the tools admin service. */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import type { Paged, ToolSummary } from "@/features/catalogs";
import { createAdminTool, deleteAdminTool, fetchAdminTools, updateAdminTool } from "../../services/tools-admin.service";
import type { ToolPayload, ToolsQuery } from "../models/tools-admin";

export const fetchAdminToolsService = createApiThunk<Paged<ToolSummary>, ToolsQuery>("admin/tools/fetchAll", fetchAdminTools);

export const updateAdminToolService = createApiThunk<ToolSummary, { id: string; update: ToolPayload }>(
  "admin/tools/update",
  ({ id, update }) => updateAdminTool(id, update),
);

export const createAdminToolService = createApiThunk<ToolSummary, ToolPayload>("admin/tools/create", createAdminTool);

export const deleteAdminToolService = createApiThunk<string, string>("admin/tools/delete", async (id) => {
  await deleteAdminTool(id);
  return id;
});
