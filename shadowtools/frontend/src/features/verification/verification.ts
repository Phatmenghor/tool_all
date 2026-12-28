/* Verification dashboard data: the API reads the same evidence the Excel report is built from. */
import { axiosClientWithAuth } from "@/utils/axios";

const API = "/api/v1/admin/verification";

export const STAGES = ["PENDING", "TESTING", "FAILED", "RETESTING", "VISUAL REVIEW", "VERIFIED", "APPROVED"] as const;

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
  found: number;
  open: number;
  performance: string;
  worker: string;
  ai?: string[];
  lastAction?: string;
  lastTested: string;
  variants: Record<string, VariantResult>;
};
export type VerificationStatus = {
  generated: string;
  commit: string;
  paused: boolean;
  queued: number;
  /** Tools in the report, tools matching the query, and the one page of them that was asked for. */
  all: number;
  total: number;
  counts: Record<string, number>;
  categories: string[];
  tools: VerifiedTool[];
  slugs?: string[];
};
export type StatusQuery = {
  page?: number;
  size?: number;
  category?: string;
  stage?: string;
  who?: string;
  search?: string;
  slugs?: string;
  slugsOnly?: boolean;
};

export const fetchStatus = async (params: StatusQuery): Promise<VerificationStatus> =>
  (await axiosClientWithAuth.get(`${API}/status`, { params })).data;
export type Worker = {
  id: string;
  state: string;
  slug?: string;
  step?: string;
  category?: string;
  variant?: string;
  locale?: string;
  theme?: string;
  viewport?: { width: number; height: number };
  done?: number;
  total?: number;
  shot?: string | null;
  since?: string;
  at?: string;
};
export type Agent = { agent: string; ai: string; slug: string; step: string; note?: string; task?: string; at: string };
export type LiveEvent = { at: string; type: string; worker?: string; slug?: string; category?: string; variant?: string; note?: string };
export type Fix = { id: string; owner: string; status: string; signature: string; slugs: string[]; updated: string };
export type Live = {
  at: string;
  state: string;
  build: string;
  commit: string;
  target: number;
  max: number;
  load: number;
  cpus: number;
  totals: Record<string, number>;
  workers: Worker[];
  agents?: Agent[];
  statusAt?: string;
  retestQueued: number;
  fixes: Fix[];
  tasks: { id: string; owner: string; updated: string; title: string }[];
  events: LiveEvent[];
  failures: { slug: string; variant: string; note: string; at: string }[];
};

export const fetchLive = async (): Promise<Live> => (await axiosClientWithAuth.get(`${API}/live`)).data;
export const fetchScreenshot = async (path: string): Promise<Blob> =>
  (await axiosClientWithAuth.get(`${API}/screenshot`, { params: { path }, responseType: "blob" })).data;
export const fetchReport = async (): Promise<Blob> => (await axiosClientWithAuth.get(`${API}/report`, { responseType: "blob" })).data;
export const queueRetest = async (slugs: string[]): Promise<number> =>
  (await axiosClientWithAuth.post(`${API}/queue`, { slugs })).data.data;
export const setPaused = async (paused: boolean): Promise<void> => {
  await axiosClientWithAuth.post(`${API}/pause`, { paused });
};

export type AiProvider = {
  id: string;
  name: string;
  account: string | null;
  connection: string;
  quota: string;
  usedPercent: number | null;
  windows: { label: string; usedPercent: number; resetsAt: string | null }[];
  readAt: string | null;
  tasks: string[];
  completed?: number;
  remaining?: number;
};
export type AiStatus = { at: string; providers: AiProvider[] };

export const fetchAi = async (): Promise<AiStatus> => (await axiosClientWithAuth.get(`${API}/ai`)).data;
export const refreshAi = async (): Promise<void> => {
  await axiosClientWithAuth.post(`${API}/ai/refresh`);
};
