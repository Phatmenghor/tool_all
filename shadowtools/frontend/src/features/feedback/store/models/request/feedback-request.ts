/** Request payload types for feedback. */
import { BaseGetAllRequest } from "@/utils/common/get-all-request";
import { FeedbackStatus } from "../response/feedback-response";

export interface AllFeedbackRequest extends BaseGetAllRequest {
  status?: FeedbackStatus;
  toolSlug?: string;
  read?: boolean;
  rating?: number;
}

export interface UpdateFeedbackRequest {
  id: string;
  status: FeedbackStatus;
  adminNote?: string | null;
}

/** Public form body. `website` is a hidden honeypot that must stay empty. */
export interface SubmitFeedbackRequest {
  toolSlug: string;
  rating?: number;
  message: string;
  contactName?: string;
  contactEmail?: string;
  locale?: string;
  website?: string;
}
