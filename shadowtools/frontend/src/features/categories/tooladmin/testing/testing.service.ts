/* Admin tool testing API (/api/v1/admin/tool-testing). */
import { axiosClientWithAuth } from "@/utils/axios";
import type { Paged } from "@/features/categories";
import {
  toToolRow,
  type BulkAction,
  type ManualReview,
  type TestingDetail,
  type TestingRow,
  type ToolRow,
} from "./testing.model";

const API = "/api/v1/admin/tool-testing";
type Body = Record<string, unknown>;

export async function fetchTestingTools(body: Body): Promise<Paged<ToolRow>> {
  const page = (await axiosClientWithAuth.post(`${API}/all`, body)).data.data as Paged<TestingRow>;
  return { ...page, content: page.content.map(toToolRow) };
}

export async function fetchTestingDetail(toolId: string): Promise<TestingDetail> {
  return (await axiosClientWithAuth.get(`${API}/${toolId}`)).data.data;
}

export async function saveManualReview(toolId: string, review: ManualReview): Promise<TestingRow> {
  return (await axiosClientWithAuth.put(`${API}/${toolId}/manual`, review)).data.data;
}

export async function bulkTestingAction(body: {
  toolIds: string[];
  action: BulkAction;
  reason?: string;
  priority?: string;
}): Promise<{ processed: number; skipped: number }> {
  return (await axiosClientWithAuth.post(`${API}/bulk`, body)).data.data;
}
