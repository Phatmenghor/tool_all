/**
 * Tool usage logs - async thunks and plain helpers. Admin endpoints need a token; popular / trending are public.
 * Every call is a POST with a JSON body (the usage API has no path or query parameters).
 */
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import type {
  AllToolUsageRequest,
  CreateToolUsageRequest,
  DeleteAllToolUsageRequest,
  ExportToolUsageRequest,
  PopularToolsRequest,
  ToolUsageStatsRequest,
  UpdateToolUsageRequest,
} from "../models/request/tool-usage-request";
import type {
  AllToolUsageResponseModel,
  PopularToolItem,
  ToolUsageLogResponse,
  ToolUsageStats,
} from "../models/response/tool-usage-response";

const BASE = "/api/v1/admin/tool-usage";

export const fetchAllToolUsageService = createApiThunk<AllToolUsageResponseModel, AllToolUsageRequest>(
  "toolUsage/fetchAll",
  async (params) => (await axiosClientWithAuth.post(`${BASE}/all`, params)).data.data,
);

export const fetchToolUsageByIdService = createApiThunk<ToolUsageLogResponse, string>(
  "toolUsage/fetchById",
  async (id) => (await axiosClientWithAuth.post(`${BASE}/get`, { id })).data.data,
);

export const createToolUsageService = createApiThunk<ToolUsageLogResponse, CreateToolUsageRequest>(
  "toolUsage/create",
  async (body) => (await axiosClientWithAuth.post(`${BASE}/create`, body)).data.data,
);

export const updateToolUsageService = createApiThunk<ToolUsageLogResponse, UpdateToolUsageRequest>(
  "toolUsage/update",
  async (body) => (await axiosClientWithAuth.post(`${BASE}/update`, body)).data.data,
);

export const deleteToolUsageService = createApiThunk<ToolUsageLogResponse, string>(
  "toolUsage/delete",
  async (id) => (await axiosClientWithAuth.post(`${BASE}/delete`, { id })).data.data,
);

/** Bulk delete by filter. The server refuses it without `confirm: true`. */
export const deleteAllToolUsageService = createApiThunk<{ deleted: number }, DeleteAllToolUsageRequest>(
  "toolUsage/deleteAll",
  async (body) => (await axiosClientWithAuth.post(`${BASE}/delete-all`, body)).data.data,
);

export const fetchToolUsageStatsService = createApiThunk<ToolUsageStats, ToolUsageStatsRequest | void>(
  "toolUsage/stats",
  async (body) => (await axiosClientWithAuth.post(`${BASE}/stats`, body ?? {})).data.data,
);

/** CSV export of the filtered rows: returns the file as a Blob plus the server's suggested file name. */
export async function exportToolUsage(body: ExportToolUsageRequest): Promise<{ blob: Blob; fileName: string }> {
  const res = await axiosClientWithAuth.post(`${BASE}/export`, body, { responseType: "blob" });
  const disposition = String(res.headers?.["content-disposition"] ?? "");
  const fileName = /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? "tool-usage.csv";
  return { blob: res.data as Blob, fileName };
}

/** Public: most opened tools from real (non-test) usage. Resolves to [] on any failure so a page never breaks on it. */
export async function fetchPopularTools(body: PopularToolsRequest = {}): Promise<PopularToolItem[]> {
  try {
    return (await axiosClient.post("/api/v1/public/tool-usage/popular", body)).data.data ?? [];
  } catch {
    return [];
  }
}

/** Public: tools whose views grew the most against the previous period. */
export async function fetchTrendingTools(body: PopularToolsRequest = {}): Promise<PopularToolItem[]> {
  try {
    return (await axiosClient.post("/api/v1/public/tool-usage/trending", body)).data.data ?? [];
  } catch {
    return [];
  }
}
