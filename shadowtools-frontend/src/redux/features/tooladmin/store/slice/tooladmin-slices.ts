/**
 * Slices for the admin tool catalog, all built with the shared CRUD factory.
 */
import { createCrudSlice } from "@/redux/store/crud-factory";
import { ToolSummary } from "@/types/catalog";
import {
  fetchAdminToolsService,
  updateAdminToolService,
} from "../thunks/tooladmin-thunks";

export interface ToolFilters { search: string; pageNo: number; categorySlug: string; status: string }

const toolsSlice = createCrudSlice<ToolSummary, ToolFilters>({
  name: "adminTools",
  initialFilters: { search: "", pageNo: 1, categorySlug: "ALL", status: "ALL" },
  thunks: { fetchAll: fetchAdminToolsService, update: updateAdminToolService },
});

export const toolsActions = toolsSlice.actions;
export const adminToolsReducer = toolsSlice.reducer;
