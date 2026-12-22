/** Selectors that read tooladmin state. */
import { createCrudSelectors } from "@/redux/store/crud-factory";
import { createCrudStateHook } from "@/redux/store/crud-factory";
import { ToolSummary } from "@/features/catalogs";
import type { ToolFilters } from "../slice/tooladmin-slices";

export const adminToolSelectors = createCrudSelectors<ToolSummary, ToolFilters>("adminTools");

export const useAdminToolsState = createCrudStateHook(adminToolSelectors);
