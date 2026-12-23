/* Tool feedback: Redux thunks over the feedback service (plain helpers are re-exported for callers that need no state). */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import * as api from "../../services/feedback.service";
import type { AllFeedbackRequest, UpdateFeedbackRequest } from "../models/request/feedback-request";
import type { AllFeedbackResponseModel, FeedbackResponseModel, FeedbackStats } from "../models/response/feedback-response";

export { fetchFeedbackHistory, submitFeedback } from "../../services/feedback.service";

export const fetchAllFeedbackService = createApiThunk<AllFeedbackResponseModel, AllFeedbackRequest>(
  "feedback/fetchAll",
  api.fetchAllFeedback,
);

export const updateFeedbackService = createApiThunk<FeedbackResponseModel, UpdateFeedbackRequest>("feedback/update", api.updateFeedback);

export const fetchFeedbackByIdService = createApiThunk<FeedbackResponseModel, string>("feedback/fetchById", api.fetchFeedbackById);

export const deleteFeedbackService = createApiThunk<FeedbackResponseModel, string>("feedback/delete", api.deleteFeedback);

export const fetchFeedbackStatsService = createApiThunk<FeedbackStats, void>("feedback/stats", () => api.fetchFeedbackStats());

export const fetchFeedbackUnreadService = createApiThunk<number, void>("feedback/unread", () => api.fetchFeedbackUnread());
