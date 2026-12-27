/* Verification dashboard data: the API reads the same evidence the Excel report is built from. */
import { axiosClientWithAuth } from "@/utils/axios";

const API = "/api/v1/admin/verification";

export const STAGES = ["PENDING", "TESTING", "FAILED", "RETESTING", "VISUAL REVIEW", "VERIFIED"] as const;

export type VariantResult = { status: string; note: string; shots: string[]; actions: Record<string, string> };
export type VerifiedTool = {
  slug: string;
  name: string;
  category: string;
  subcategory: string;
  public: boolean;
  stage: string;
  automated: string;
  visual: string;
  percent: number;
  checks: Record<string, string>;
  issues: string;
  performance: string;
  worker: string;
  lastTested: string;
  variants: Record<string, VariantResult>;
};
export type VerificationStatus = { generated: string; commit: string; paused: boolean; queued: number; tools: VerifiedTool[] };

export const fetchStatus = async (): Promise<VerificationStatus> => (await axiosClientWithAuth.get(`${API}/status`)).data;
export const fetchScreenshot = async (path: string): Promise<Blob> =>
  (await axiosClientWithAuth.get(`${API}/screenshot`, { params: { path }, responseType: "blob" })).data;
export const fetchReport = async (): Promise<Blob> => (await axiosClientWithAuth.get(`${API}/report`, { responseType: "blob" })).data;
export const queueRetest = async (slugs: string[]): Promise<number> => (await axiosClientWithAuth.post(`${API}/queue`, { slugs })).data.data;
export const setPaused = async (paused: boolean): Promise<void> => {
  await axiosClientWithAuth.post(`${API}/pause`, { paused });
};
