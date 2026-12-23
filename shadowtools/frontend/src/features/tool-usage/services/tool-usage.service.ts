/* Tool usage API: admin logs (token needed) and public popular / trending lists. Every call is a POST with a JSON body. */
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";
import type {
  AllToolUsageRequest,
  CreateToolUsageRequest,
  DeleteAllToolUsageRequest,
  ExportToolUsageRequest,
  PopularToolsRequest,
  ToolUsageStatsRequest,
  UpdateToolUsageRequest,
} from "../store/models/request/tool-usage-request";
import type {
  AllToolUsageResponseModel,
  PopularToolItem,
  ToolUsageLogResponse,
  ToolUsageStats,
} from "../store/models/response/tool-usage-response";

const API = "/api/v1/admin/tool-usage";
const PUBLIC_API = "/api/v1/public/tool-usage";

/** One page of usage logs. */
export async function fetchAllToolUsage(params: AllToolUsageRequest): Promise<AllToolUsageResponseModel> {
  return (await axiosClientWithAuth.post(`${API}/all`, params)).data.data;
}

/** One usage log by id. */
export async function fetchToolUsageById(id: string): Promise<ToolUsageLogResponse> {
  return (await axiosClientWithAuth.post(`${API}/get`, { id })).data.data;
}

/** Creates a usage log. */
export async function createToolUsage(body: CreateToolUsageRequest): Promise<ToolUsageLogResponse> {
  return (await axiosClientWithAuth.post(`${API}/create`, body)).data.data;
}

/** Updates a usage log. */
export async function updateToolUsage(body: UpdateToolUsageRequest): Promise<ToolUsageLogResponse> {
  return (await axiosClientWithAuth.post(`${API}/update`, body)).data.data;
}

/** Deletes one usage log. */
export async function deleteToolUsage(id: string): Promise<ToolUsageLogResponse> {
  return (await axiosClientWithAuth.post(`${API}/delete`, { id })).data.data;
}

/** Bulk delete by filter. The server refuses it without `confirm: true`. */
export async function deleteAllToolUsage(body: DeleteAllToolUsageRequest): Promise<{ deleted: number }> {
  return (await axiosClientWithAuth.post(`${API}/delete-all`, body)).data.data;
}

/** Usage statistics for the optional filter. */
export async function fetchToolUsageStats(body: ToolUsageStatsRequest = {}): Promise<ToolUsageStats> {
  return (await axiosClientWithAuth.post(`${API}/stats`, body)).data.data;
}

/** CSV export of the filtered rows: the file as a Blob plus the server's suggested file name. */
export async function exportToolUsage(body: ExportToolUsageRequest): Promise<{ blob: Blob; fileName: string }> {
  const res = await axiosClientWithAuth.post(`${API}/export`, body, { responseType: "blob" });
  const disposition = String(res.headers?.["content-disposition"] ?? "");
  const fileName = /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? "tool-usage.csv";
  return { blob: res.data as Blob, fileName };
}

/** Public: most opened tools from real (non-test) usage. Resolves to [] on any failure so a page never breaks on it. */
export async function fetchPopularTools(body: PopularToolsRequest = {}): Promise<PopularToolItem[]> {
  try {
    return (await axiosClient.post(`${PUBLIC_API}/popular`, body)).data.data ?? [];
  } catch {
    return [];
  }
}

/** Public: tools whose views grew the most against the previous period ([] on failure). */
export async function fetchTrendingTools(body: PopularToolsRequest = {}): Promise<PopularToolItem[]> {
  try {
    return (await axiosClient.post(`${PUBLIC_API}/trending`, body)).data.data ?? [];
  } catch {
    return [];
  }
}
