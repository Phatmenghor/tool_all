import type { ApiResponse, PaginationResponse } from "@/lib/api-contract";
import type {
  Movie,
  HomeCatalog,
  AllMoviesRequest,
  MovieRequest,
  VideoPreviewRequest,
  VideoPreviewResult,
  UploadedVideoResult,
} from "./movies.model";
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";

/** Loads a page of movies for the admin list. */
export async function fetchAdminMovies(params: AllMoviesRequest, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.post<ApiResponse<PaginationResponse<Movie>>>(
    "/api/v1/admin/movies/all",
    params,
    { signal },
  );
  return response.data.data;
}

/** Loads movie details by ID. */
export async function fetchAdminMovieById(id: string, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.get<ApiResponse<Movie>>(
    `/api/v1/admin/movies/${encodeURIComponent(id)}`,
    { signal },
  );
  return response.data.data;
}

/** Creates a new movie. */
export async function createAdminMovie(data: MovieRequest) {
  const response = await axiosClientWithAuth.post<ApiResponse<Movie>>(
    "/api/v1/admin/movies",
    data,
  );
  return response.data.data;
}

/** Updates a movie by ID. */
export async function updateAdminMovie(id: string, data: MovieRequest) {
  const response = await axiosClientWithAuth.put<ApiResponse<Movie>>(
    `/api/v1/admin/movies/${encodeURIComponent(id)}`,
    data,
  );
  return response.data.data;
}

/** Deletes a movie by ID. */
export async function deleteAdminMovie(id: string) {
  const response = await axiosClientWithAuth.delete<ApiResponse<Movie>>(
    `/api/v1/admin/movies/${encodeURIComponent(id)}`,
  );
  return response.data.data;
}

/** Loads a page of movies from the public catalog. */
export async function fetchPublicMovies(params: AllMoviesRequest, signal?: AbortSignal) {
  const response = await axiosClient.post<ApiResponse<PaginationResponse<Movie>>>(
    "/api/v1/movies/all",
    params,
    { signal, timeout: 5000 },
  );
  return response.data.data;
}

/** Loads the movie collections shown on the public home page. */
export async function fetchPublicMovieHome() {
  const response = await axiosClient.post<ApiResponse<HomeCatalog>>(
    "/api/v1/movies/home",
    {},
    { timeout: 5000 },
  );
  return response.data.data;
}

/** Loads a movie's public catalog details. */
export async function fetchPublicMovieById(id: string) {
  const response = await axiosClient.get<ApiResponse<Movie>>(
    `/api/v1/movies/${encodeURIComponent(id)}`,
    { timeout: 5000 },
  );
  return response.data.data;
}

/** Requests preview metadata for a provider video URL. */
export async function previewAdminVideo(data: VideoPreviewRequest) {
  const response = await axiosClientWithAuth.post<ApiResponse<VideoPreviewResult>>(
    "/api/v1/admin/videos/preview",
    data,
  );
  return response.data.data;
}

/** Uploads a video with its provider and title. */
export async function uploadAdminVideo(fields: FormData) {
  const response = await axiosClientWithAuth.post<ApiResponse<UploadedVideoResult>>(
    "/api/v1/admin/videos/upload",
    fields,
    { timeout: 540000 },
  );
  return response.data.data;
}
