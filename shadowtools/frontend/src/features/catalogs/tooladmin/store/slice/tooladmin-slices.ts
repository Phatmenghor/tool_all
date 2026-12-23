/**
 * Slices for the admin tool catalog, all built with the shared CRUD factory.
 */
import { createCrudSlice } from "@/redux/store/crud-factory";
import { ToolSummary } from "@/features/catalogs";
import { fetchAdminToolsService, updateAdminToolService } from "../thunks/tooladmin-thunks";

export interface ToolFilters {
  search: string;
  pageNo: number;
  pageSize: number;
  catalogSlug: string;
  status: string;
  strategy: string;
}

export const TOOL_DEFAULT_FILTERS: ToolFilters = {
  search: "",
  pageNo: 1,
  pageSize: 15,
  catalogSlug: "ALL",
  status: "ALL",
  strategy: "ALL",
};

const toolsSlice = createCrudSlice<ToolSummary, ToolFilters>({
  name: "adminTools",
  initialFilters: TOOL_DEFAULT_FILTERS,
  thunks: { fetchAll: fetchAdminToolsService, update: updateAdminToolService },
});

export const toolsActions = toolsSlice.actions;
export const adminToolsReducer = toolsSlice.reducer;
