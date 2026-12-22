/** Response types for feedback. */
import { PagedData } from "@/redux/store/crud-factory";

export const FEEDBACK_STATUSES = ["PENDING", "APPROVED", "REJECTED", "DONE"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];


export interface FeedbackResponseModel {
  id: string;
  toolSlug: string;
  toolName: string;
  rating?: number | null;
  message: string;
  contactName?: string | null;
  contactEmail?: string | null;
  userId?: string | null;
  locale?: string | null;
  status: FeedbackStatus;
  isRead: boolean;
  readAt?: string | null;
  adminNote?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

/** One status step; fromStatus is null for "received". Newest first. */
export interface FeedbackHistoryItem {
  id: string | null;
  fromStatus: FeedbackStatus | null;
  toStatus: FeedbackStatus;
  note?: string | null;
  actor: string;
  createdAt: string;
}

export type AllFeedbackResponseModel = PagedData<FeedbackResponseModel>;

export interface FeedbackStats {
  total: number;
  unread: number;
  byStatus: Record<FeedbackStatus, number>;
  avgRating: number | null;
  ratingCount: number;
  ratingDistribution: Record<string, number>;
  daily30d: { date: string; count: number }[];
  topTools: { toolSlug: string; toolName: string; count: number; avgRating: number | null }[];
  recent: FeedbackResponseModel[];
}
