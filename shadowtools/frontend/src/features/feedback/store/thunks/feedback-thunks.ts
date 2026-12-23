/**
 * Tool feedback - async thunks. Submitting is public; everything else is admin.
 */
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import { AllFeedbackRequest, SubmitFeedbackRequest, UpdateFeedbackRequest } from "../models/request/feedback-request";
import { AllFeedbackResponseModel, FeedbackHistoryItem, FeedbackResponseModel, FeedbackStats } from "../models/response/feedback-response";

export const fetchAllFeedbackService = createApiThunk<AllFeedbackResponseModel, AllFeedbackRequest>(
  "feedback/fetchAll",
  async (params) => (await axiosClientWithAuth.post("/api/v1/admin/feedback/all", params)).data.data,
);

export const updateFeedbackService = createApiThunk<FeedbackResponseModel, UpdateFeedbackRequest>(
  "feedback/update",
  async ({ id, ...body }) => (await axiosClientWithAuth.put(`/api/v1/admin/feedback/${id}`, body)).data.data,
);

/** Detail API: opening a message's details marks it read on the server. */
export const fetchFeedbackByIdService = createApiThunk<FeedbackResponseModel, string>(
  "feedback/fetchById",
  async (id) => (await axiosClientWithAuth.get(`/api/v1/admin/feedback/${id}`)).data.data,
);

export const deleteFeedbackService = createApiThunk<FeedbackResponseModel, string>(
  "feedback/delete",
  async (id) => (await axiosClientWithAuth.delete(`/api/v1/admin/feedback/${id}`)).data.data,
);

export const fetchFeedbackStatsService = createApiThunk<FeedbackStats, void>(
  "feedback/stats",
  async () => (await axiosClientWithAuth.get("/api/v1/admin/feedback/stats")).data.data,
);

export const fetchFeedbackUnreadService = createApiThunk<number, void>(
  "feedback/unread",
  async () => (await axiosClientWithAuth.get("/api/v1/admin/feedback/unread-count")).data.data,
);

/** Status history of one message, newest first. */
export async function fetchFeedbackHistory(id: string): Promise<FeedbackHistoryItem[]> {
  return (await axiosClientWithAuth.get(`/api/v1/admin/feedback/${id}/history`)).data.data;
}

/** Public: works signed in or not. */
export async function submitFeedback(body: SubmitFeedbackRequest): Promise<{ id: string; createdAt: string }> {
  return (await axiosClient.post("/api/v1/public/feedback", body)).data.data;
}
