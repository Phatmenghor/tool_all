/**
 * Slices for the admin tool category, all built with the shared CRUD factory.
 */
import { createCrudSlice } from "@/redux/store/crud-factory";
import { ToolSummary, type ToolTestStatus } from "@/features/categories";
import {
  deleteAdminToolService,
  fetchAdminToolsService,
  setAdminToolTestStatusService,
  updateAdminToolService,
} from "../thunks/tooladmin-thunks";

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

/** Sets one row's mark in the loaded page (no-op when the row is not on it). */
function markRow(rows: ToolSummary[] | undefined, id: string, testStatus: ToolTestStatus) {
  const row = rows?.find((r) => r.id === id);
  if (row) row.testStatus = testStatus;
}

const toolsSlice = createCrudSlice<ToolSummary, ToolFilters>({
  name: "adminTools",
  initialFilters: TOOL_DEFAULT_FILTERS,
  // the delete thunk resolves with the id only; the factory removes the row by the thunk argument
  thunks: { fetchAll: fetchAdminToolsService, update: updateAdminToolService, remove: deleteAdminToolService as never },
  // optimistic: the row changes at once and goes back if saving fails
  extra: (builder) => {
    builder
      .addCase(setAdminToolTestStatusService.pending, (state, { meta }) => markRow(state.data?.content, meta.arg.id, meta.arg.status))
      .addCase(setAdminToolTestStatusService.rejected, (state, { meta }) =>
        markRow(state.data?.content, meta.arg.id, meta.arg.status === "SUCCESS" ? "PENDING" : "SUCCESS"),
      );
  },
});

export const toolsActions = toolsSlice.actions;

export const adminToolsReducer = toolsSlice.reducer;
