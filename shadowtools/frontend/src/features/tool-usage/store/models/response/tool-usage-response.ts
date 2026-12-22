/** Response types for tool usage logs (admin CRUD, stats) and the public popular / trending lists. */
export const USAGE_SOURCES = ["DIRECT", "CATALOG", "SEARCH", "SHARE", "RELATED", "MANUAL"] as const;
export type UsageSource = (typeof USAGE_SOURCES)[number];

export interface ToolUsageLogResponse {
  id: string;
  toolId: string;
  toolSlug: string;
  toolName: string;
  catalogSlug: string | null;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
  guest: boolean;
  guestKey: string | null;
  source: UsageSource;
  openId: string | null;
  occurredAt: string;
  test: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AllToolUsageResponseModel {
  content: ToolUsageLogResponse[];
  pageNo: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  first?: boolean;
  last?: boolean;
  hasNext?: boolean;
  hasPrevious?: boolean;
}

export interface PopularToolItem {
  rank: number;
  slug: string;
  name: string;
  catalogSlug: string | null;
  views: number;
  previousViews: number;
  growthPercent: number | null;
}

export interface UsageDailyPoint {
  date: string;
  registered: number;
  guest: number;
  total: number;
}

export interface UsageCatalogViews {
  catalogSlug: string;
  views: number;
}

export interface ToolUsageStats {
  days: number;
  includeTest: boolean;
  totalViews: number;
  viewsToday: number;
  views7d: number;
  views30d: number;
  viewsInWindow: number;
  registeredViews: number;
  guestViews: number;
  uniqueUsers: number;
  uniqueGuests: number;
  testRecords: number;
  daily: UsageDailyPoint[];
  popular: PopularToolItem[];
  trending: PopularToolItem[];
  catalogs: UsageCatalogViews[];
  recent: ToolUsageLogResponse[];
}
