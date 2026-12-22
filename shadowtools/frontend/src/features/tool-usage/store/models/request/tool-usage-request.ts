/** Request payloads for tool usage logs. Every endpoint takes a JSON body: no path or query parameters. */
import { BaseGetAllRequest } from "@/utils/common/get-all-request";
import type { UsageSource } from "../response/tool-usage-response";

/** Filter fields shared by list, export and delete-all. */
export interface ToolUsageFilter {
  toolSlugs?: string[];
  catalogSlug?: string;
  actor?: "REGISTERED" | "GUEST";
  userId?: string;
  source?: UsageSource;
  test?: boolean;
  from?: string;
  to?: string;
}

export interface AllToolUsageRequest extends BaseGetAllRequest, ToolUsageFilter {}

export interface CreateToolUsageRequest {
  toolSlug: string;
  userId?: string;
  guestKey?: string;
  source?: UsageSource;
  occurredAt?: string;
  test?: boolean;
}

export interface UpdateToolUsageRequest {
  id: string;
  toolSlug?: string;
  userId?: string;
  clearUser?: boolean;
  guestKey?: string;
  source?: UsageSource;
  occurredAt?: string;
  test?: boolean;
}

export interface DeleteAllToolUsageRequest extends ToolUsageFilter {
  search?: string;
  confirm: true;
}

export interface ExportToolUsageRequest extends ToolUsageFilter {
  search?: string;
  maxRows?: number;
}

export interface ToolUsageStatsRequest {
  days?: number;
  limit?: number;
  includeTest?: boolean;
}

export interface PopularToolsRequest {
  days?: number;
  limit?: number;
}
