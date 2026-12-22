import type { ApiResponse, PaginationResponse } from "@/lib/api-contract";
import type { MovieType, AllMovieTypesRequest, MovieTypeRequest } from "./movie-types.model";
import { collectPages } from "@/features/shared/collect-pages";
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";

/** Loads a page of movie types for the admin list. */
export async function fetchAdminMovieTypes(params: AllMovieTypesRequest, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.post<ApiResponse<PaginationResponse<MovieType>>>(
    "/api/v1/admin/movie-types/all",
    params,
    { signal },
  );
  return response.data.data;
}

/** Loads movie type details by ID. */
export async function fetchAdminMovieTypeById(id: string, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.get<ApiResponse<MovieType>>(
    `/api/v1/admin/movie-types/${encodeURIComponent(id)}`,
    { signal },
  );
  return response.data.data;
}

/** Creates a new movie type. */
export async function createAdminMovieType(data: MovieTypeRequest) {
  const response = await axiosClientWithAuth.post<ApiResponse<MovieType>>(
    "/api/v1/admin/movie-types",
    data,
  );
  return response.data.data;
}

/** Updates a movie type by ID. */
export async function updateAdminMovieType(id: string, data: MovieTypeRequest) {
  const response = await axiosClientWithAuth.put<ApiResponse<MovieType>>(
    `/api/v1/admin/movie-types/${encodeURIComponent(id)}`,
    data,
  );
  return response.data.data;
}

/** Deletes a movie type by ID. */
export async function deleteAdminMovieType(id: string) {
  const response = await axiosClientWithAuth.delete<ApiResponse<MovieType>>(
    `/api/v1/admin/movie-types/${encodeURIComponent(id)}`,
  );
  return response.data.data;
}

async function fetchPublicMovieTypePage(params: AllMovieTypesRequest) {
  const response = await axiosClient.post<ApiResponse<PaginationResponse<MovieType>>>(
    "/api/v1/movie-types/all",
    params,
    { timeout: 5000 },
  );
  return response.data.data;
}

/** Collects all public movie types across catalog pages. */
export function fetchPublicMovieTypes() {
  return collectPages(pageNo => fetchPublicMovieTypePage({ pageNo, pageSize: 100 }));
}

/** Loads all movie types in name order for the requested locale. */
export function fetchAllAdminMovieTypes(locale: AllMovieTypesRequest["locale"], signal?: AbortSignal) {
  return collectPages(pageNo =>
    fetchAdminMovieTypes(
      { pageNo, pageSize: 100, sortBy: "name", sortDirection: "ASC", locale },
      signal,
    ),
  );
}
