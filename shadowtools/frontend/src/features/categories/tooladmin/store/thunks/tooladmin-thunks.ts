/* Admin tools (staff-only endpoints): Redux thunks over the tools admin service. */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import type { Paged, ToolSummary, ToolTestStatus } from "@/features/categories";
import { deleteAdminTool, fetchAdminTools, updateAdminTool, updateAdminToolTestStatus } from "../../services/tools-admin.service";
import type { ToolPayload, ToolsQuery } from "../models/tools-admin";

export const fetchAdminToolsService = createApiThunk<Paged<ToolSummary>, ToolsQuery>("admin/tools/fetchAll", fetchAdminTools);

export const updateAdminToolService = createApiThunk<ToolSummary, { id: string; update: ToolPayload }>(
  "admin/tools/update",
  ({ id, update }) => updateAdminTool(id, update),
);

export const deleteAdminToolService = createApiThunk<string, string>("admin/tools/delete", async (id) => {
  await deleteAdminTool(id);
  return id;
});

export const setAdminToolTestStatusService = createApiThunk<
  { id: string; testStatus: ToolTestStatus },
  { id: string; status: ToolTestStatus }
>("admin/tools/testStatus", ({ id, status }) => updateAdminToolTestStatus(id, status));
