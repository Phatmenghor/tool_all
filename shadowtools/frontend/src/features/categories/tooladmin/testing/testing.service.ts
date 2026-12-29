/* Admin tool testing API (/api/v1/admin/tool-testing). */
import { axiosClientWithAuth } from "@/utils/axios";
import type { Paged } from "@/features/categories";
import {
  toToolRow,
  type BulkAction,
  type HistoryEntry,
  type ManualReview,
  type TestingDetail,
  type TestingRow,
  type TestingStats,
  type ToolRow,
} from "./testing.model";

const API = "/api/v1/admin/tool-testing";
type Body = Record<string, unknown>;

export async function fetchTestingTools(body: Body): Promise<Paged<ToolRow>> {
  const page = (await axiosClientWithAuth.post(`${API}/all`, body)).data.data as Paged<TestingRow>;
  return { ...page, content: page.content.map(toToolRow) };
}

export async function fetchTestingStats(body: Body): Promise<TestingStats> {
  return (await axiosClientWithAuth.post(`${API}/stats`, body)).data.data;
}

export async function fetchTestingDetail(toolId: string): Promise<TestingDetail> {
  return (await axiosClientWithAuth.get(`${API}/${toolId}`)).data.data;
}

export async function fetchTestingHistory(toolId: string): Promise<HistoryEntry[]> {
  return (await axiosClientWithAuth.get(`${API}/${toolId}/history`)).data.data;
}

export async function saveManualReview(toolId: string, review: ManualReview): Promise<TestingRow> {
  return (await axiosClientWithAuth.put(`${API}/${toolId}/manual`, review)).data.data;
}

export async function uploadTestingAttachment(toolId: string, file: File): Promise<void> {
  const form = new FormData();
  form.append("file", file);
  await axiosClientWithAuth.post(`${API}/${toolId}/attachment`, form, { headers: { "Content-Type": "multipart/form-data" } });
}

export async function fetchTestingAttachment(toolId: string): Promise<Blob> {
  return (await axiosClientWithAuth.get(`${API}/${toolId}/attachment`, { responseType: "blob" })).data;
}

export async function bulkTestingAction(body: {
  toolIds: string[];
  action: BulkAction;
  reason?: string;
  priority?: string;
}): Promise<{ processed: number; skipped: number }> {
  return (await axiosClientWithAuth.post(`${API}/bulk`, body)).data.data;
}

export async function importTestingEvidence(): Promise<{
  imported: number;
  unchanged: number;
  unknownSlugs: string[] | number;
  retestFlagged: number;
}> {
  return (await axiosClientWithAuth.post(`${API}/import`, {})).data.data;
}

/** The server's CSV (every column plus statistics) as text. */
export async function exportTestingCsv(body: Body): Promise<string> {
  const data = (await axiosClientWithAuth.post(`${API}/export`, body, { responseType: "text" })).data;
  return String(data);
}

/** True when a save was refused because someone else saved first. */
export const isStaleVersion = (error: unknown) => (error as { response?: { status?: number } })?.response?.status === 409;
