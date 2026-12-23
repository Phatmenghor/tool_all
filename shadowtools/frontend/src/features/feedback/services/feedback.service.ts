/* Feedback API: submitting is public; reading and reviewing is admin. */
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";
import type { AllFeedbackRequest, SubmitFeedbackRequest, UpdateFeedbackRequest } from "../store/models/request/feedback-request";
import type {
  AllFeedbackResponseModel,
  FeedbackHistoryItem,
  FeedbackResponseModel,
  FeedbackStats,
} from "../store/models/response/feedback-response";

const API = "/api/v1/admin/feedback";

/** One page of feedback messages. */
export async function fetchAllFeedback(params: AllFeedbackRequest): Promise<AllFeedbackResponseModel> {
  return (await axiosClientWithAuth.post(`${API}/all`, params)).data.data;
}

/** Saves the admin review of a message. */
export async function updateFeedback({ id, ...body }: UpdateFeedbackRequest): Promise<FeedbackResponseModel> {
  return (await axiosClientWithAuth.put(`${API}/${id}`, body)).data.data;
}

/** Detail API: opening a message's details marks it read on the server. */
export async function fetchFeedbackById(id: string): Promise<FeedbackResponseModel> {
  return (await axiosClientWithAuth.get(`${API}/${id}`)).data.data;
}

/** Deletes a message. */
export async function deleteFeedback(id: string): Promise<FeedbackResponseModel> {
  return (await axiosClientWithAuth.delete(`${API}/${id}`)).data.data;
}

/** Feedback overview figures. */
export async function fetchFeedbackStats(): Promise<FeedbackStats> {
  return (await axiosClientWithAuth.get(`${API}/stats`)).data.data;
}

/** Number of unread messages. */
export async function fetchFeedbackUnread(): Promise<number> {
  return (await axiosClientWithAuth.get(`${API}/unread-count`)).data.data;
}

/** Status history of one message, newest first. */
export async function fetchFeedbackHistory(id: string): Promise<FeedbackHistoryItem[]> {
  return (await axiosClientWithAuth.get(`${API}/${id}/history`)).data.data;
}

/** Public: works signed in or not. */
export async function submitFeedback(body: SubmitFeedbackRequest): Promise<{ id: string; createdAt: string }> {
  return (await axiosClient.post("/api/v1/public/feedback", body)).data.data;
}
