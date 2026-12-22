import type { ApiResponse, PaginationResponse } from "@/lib/api-contract";
import type { MovieComment, CommentUpdateRequest, CommentCreateRequest, AllCommentsRequest, PublicCommentsRequest } from "./comments.model";
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";

export async function fetchAdminComments(params: AllCommentsRequest, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.post<ApiResponse<PaginationResponse<MovieComment>>>(
    "/api/v1/admin/comments/all", params, { signal },
  );
  return response.data.data;
}

export async function fetchAdminCommentById(id: string, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.get<ApiResponse<MovieComment>>(
    `/api/v1/admin/comments/${encodeURIComponent(id)}`, { signal },
  );
  return response.data.data;
}

export async function deleteAdminComment(id: string) {
  const response = await axiosClientWithAuth.delete<ApiResponse<MovieComment>>(
    `/api/v1/admin/comments/${encodeURIComponent(id)}`,
  );
  return response.data.data;
}

export async function fetchPublicComments(params: PublicCommentsRequest, signal?: AbortSignal) {
  const response = await axiosClient.post<ApiResponse<PaginationResponse<MovieComment>>>(
    "/api/v1/comments/all", params, { signal },
  );
  return response.data.data;
}

export async function createComment(data: CommentCreateRequest) {
  const response = await axiosClientWithAuth.post<ApiResponse<MovieComment>>(
    "/api/v1/comments", data,
  );
  return response.data.data;
}

export async function updateComment(id: string, data: CommentUpdateRequest) {
  const response = await axiosClientWithAuth.put<ApiResponse<MovieComment>>(
    `/api/v1/comments/${encodeURIComponent(id)}`, data,
  );
  return response.data.data;
}

export async function deleteComment(id: string) {
  const response = await axiosClientWithAuth.delete<ApiResponse<MovieComment>>(
    `/api/v1/comments/${encodeURIComponent(id)}`,
  );
  return response.data.data;
}
