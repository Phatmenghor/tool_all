import type { BaseGetAllRequest } from "@/utils/common/get-all-request";

export type MovieComment = {
  id: string;
  movie_id: string;
  movie_title: string | null;
  user_id: string;
  author_name: string;
  author_avatar: string | null;
  content: string;
  created_at: string;
  updated_at: string | null;
};

export interface CommentFilters {
  search: string;
  pageNo: number;
  pageSize: number;
}

export type AllCommentsRequest = BaseGetAllRequest;

export type PublicCommentsRequest = AllCommentsRequest & { movieId: string };

export type CommentCreateRequest = {
  movie_id: string;
  content: string;
};

export type CommentUpdateRequest = { content: string };
