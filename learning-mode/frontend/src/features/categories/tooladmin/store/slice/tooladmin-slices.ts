/**
 * Slices for the admin tool category, all built with the shared CRUD factory.
 */
import { createCrudSlice } from "@/redux/store/crud-factory";
import { ToolSummary } from "@/features/categories";
import { deleteAdminToolService, fetchAdminToolsService, updateAdminToolService } from "../thunks/tooladmin-thunks";

export interface ToolFilters {
  search: string;
  pageNo: number;
  pageSize: number;
  categorySlug: string;
  status: string;
  strategy: string;
  subcategorySlug: string;
}

export const TOOL_DEFAULT_FILTERS: ToolFilters = {
  search: "",
  pageNo: 1,
  pageSize: 15,
  categorySlug: "ALL",
  status: "ALL",
  strategy: "ALL",
  subcategorySlug: "ALL",
};

const toolsSlice = createCrudSlice<ToolSummary, ToolFilters>({
  name: "adminTools",
  initialFilters: TOOL_DEFAULT_FILTERS,
  // the delete thunk resolves with the id only; the factory removes the row by the thunk argument
  thunks: { fetchAll: fetchAdminToolsService, update: updateAdminToolService, remove: deleteAdminToolService as never },
});

export const toolsActions = toolsSlice.actions;

export const adminToolsReducer = toolsSlice.reducer;
