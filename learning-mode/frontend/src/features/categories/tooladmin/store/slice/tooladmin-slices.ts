/**
 * Slices for the admin tool category, all built with the shared CRUD factory.
 */
import { createAction, type UnknownAction } from "@reduxjs/toolkit";
import { createCrudSlice } from "@/redux/store/crud-factory";
import { replaceRow } from "@/lib/list-patch";
import { TESTING_DEFAULT_FILTERS, type TestingFilters } from "../../testing/testing-filters";
import { ToolSummary } from "@/features/categories";
import { deleteAdminToolService, fetchAdminToolsService, updateAdminToolService } from "../thunks/tooladmin-thunks";

export interface ToolFilters extends TestingFilters {
  search: string;
  pageNo: number;
  pageSize: number;
  categorySlug: string;
  status: string;
  strategy: string;
}

export const TOOL_DEFAULT_FILTERS: ToolFilters = {
  search: "",
  pageNo: 1,
  pageSize: 15,
  categorySlug: "ALL",
  status: "ALL",
  strategy: "ALL",
  ...TESTING_DEFAULT_FILTERS,
};

const toolsSlice = createCrudSlice<ToolSummary, ToolFilters>({
  name: "adminTools",
  initialFilters: TOOL_DEFAULT_FILTERS,
  // the delete thunk resolves with the id only; the factory removes the row by the thunk argument
  thunks: { fetchAll: fetchAdminToolsService, update: updateAdminToolService, remove: deleteAdminToolService as never },
});

export const toolsActions = toolsSlice.actions;
/** Updates one loaded row in place (no refetch, so page and scroll position stay). */
export const patchToolRow = createAction<{ id: string } & Record<string, unknown>>("adminTools/patchRow");

export function adminToolsReducer(state: ReturnType<typeof toolsSlice.reducer> | undefined, action: UnknownAction) {
  if (state?.data && patchToolRow.match(action)) {
    const content = replaceRow(state.data.content, action.payload as unknown as ToolSummary, (r) => r.id);
    return { ...state, data: { ...state.data, content } };
  }
  return toolsSlice.reducer(state, action);
}
