import type { BaseGetAllRequest } from "@/utils/common/get-all-request";

export type ProviderCode = "DAILYMOTION" | "RUMBLE" | "PEERTUBE";

export type Movie = {
  id: string;
  title: string;
  rating: number;
  thumbnail_url: string | null;
  provider: ProviderCode | null;
  video_url: string | null;
  embed_url: string | null;
  external_video_id: string | null;
  duration_seconds: number | null;
  category_id: string | null;
  category: string | null;
  category_km: string | null;
  movie_type_id: string | null;
  movie_type: string | null;
  movie_type_km: string | null;
  group_id: string | null;
  group: string | null;
  group_km: string | null;
};

export type HomeCatalog = Record<"featured" | "trending" | "latest" | "top", Movie[]>;

export interface MovieFilters {
  search: string;
  pageNo: number;
  pageSize: number;
  categoryId: string;
  movieTypeId: string;
  groupId: string;
}

export type AllMoviesRequest = BaseGetAllRequest &
  Partial<Pick<MovieFilters, "categoryId" | "movieTypeId" | "groupId">>;

export type MovieRequest = Pick<Movie, "title" | "rating"> &
  Partial<Pick<Movie, "thumbnail_url" | "provider" | "video_url" | "duration_seconds" | "category_id" | "movie_type_id" | "group_id">>;

export interface UpdateMovieParams {
  movieId: string;
  movieData: MovieRequest;
}

export type VideoPreviewRequest = {
  provider: ProviderCode;
  url: string;
  check: boolean;
};

export type VideoPreviewResult = Pick<Movie, "duration_seconds" | "thumbnail_url" | "embed_url"> & {
  verified: boolean | null;
};

export type UploadedVideoResult = { url: string };
