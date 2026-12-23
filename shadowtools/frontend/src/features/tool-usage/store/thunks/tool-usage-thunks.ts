/* Tool usage logs: Redux thunks over the tool-usage service (plain helpers are re-exported for callers that need no state). */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import * as api from "../../services/tool-usage.service";
import type {
  AllToolUsageRequest,
  CreateToolUsageRequest,
  DeleteAllToolUsageRequest,
  ToolUsageStatsRequest,
  UpdateToolUsageRequest,
} from "../models/request/tool-usage-request";
import type { AllToolUsageResponseModel, ToolUsageLogResponse, ToolUsageStats } from "../models/response/tool-usage-response";

export { exportToolUsage, fetchPopularTools, fetchTrendingTools } from "../../services/tool-usage.service";

export const fetchAllToolUsageService = createApiThunk<AllToolUsageResponseModel, AllToolUsageRequest>(
  "toolUsage/fetchAll",
  api.fetchAllToolUsage,
);

export const fetchToolUsageByIdService = createApiThunk<ToolUsageLogResponse, string>("toolUsage/fetchById", api.fetchToolUsageById);

export const createToolUsageService = createApiThunk<ToolUsageLogResponse, CreateToolUsageRequest>("toolUsage/create", api.createToolUsage);

export const updateToolUsageService = createApiThunk<ToolUsageLogResponse, UpdateToolUsageRequest>("toolUsage/update", api.updateToolUsage);

export const deleteToolUsageService = createApiThunk<ToolUsageLogResponse, string>("toolUsage/delete", api.deleteToolUsage);

export const deleteAllToolUsageService = createApiThunk<{ deleted: number }, DeleteAllToolUsageRequest>(
  "toolUsage/deleteAll",
  api.deleteAllToolUsage,
);

export const fetchToolUsageStatsService = createApiThunk<ToolUsageStats, ToolUsageStatsRequest | void>("toolUsage/stats", (body) =>
  api.fetchToolUsageStats(body ?? {}),
);
