/** Request payloads for tool usage logs. Every endpoint takes a JSON body: no path or query parameters. */
import { BaseGetAllRequest } from "@/utils/common/get-all-request";
import type { UsageSource } from "../response/tool-usage-response";

/** Filter fields of the list. */
interface ToolUsageFilter {
  toolSlugs?: string[];
  categorySlug?: string;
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

export interface ToolUsageStatsRequest {
  days?: number;
  limit?: number;
  includeTest?: boolean;
}

export interface PopularToolsRequest {
  days?: number;
  limit?: number;
}
