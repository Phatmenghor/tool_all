/** Selectors that read tooladmin state. */
import { createCrudSelectors } from "@/redux/store/crud-factory";
import { createCrudStateHook } from "@/redux/store/crud-factory";
import { ToolSummary } from "@/features/categories";
import type { ToolFilters } from "../slice/tooladmin-slices";

const adminToolSelectors = createCrudSelectors<ToolSummary, ToolFilters>("adminTools");

export const useAdminToolsState = createCrudStateHook(adminToolSelectors);
