import type { ApiResponse, PaginationResponse } from "@/lib/api-contract";
import type { Category, AllCategoriesRequest, CategoryRequest } from "./categories.model";
import { collectPages } from "@/features/shared/collect-pages";
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";

export async function fetchAdminCategories(params: AllCategoriesRequest, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.post<ApiResponse<PaginationResponse<Category>>>(
    "/api/v1/admin/categories/all", params, { signal },
  );
  return response.data.data;
}

export async function fetchAdminCategoryById(id: string, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.get<ApiResponse<Category>>(
    `/api/v1/admin/categories/${encodeURIComponent(id)}`, { signal },
  );
  return response.data.data;
}

export async function createAdminCategory(data: CategoryRequest) {
  const response = await axiosClientWithAuth.post<ApiResponse<Category>>(
    "/api/v1/admin/categories", data,
  );
  return response.data.data;
}

export async function updateAdminCategory(id: string, data: CategoryRequest) {
  const response = await axiosClientWithAuth.put<ApiResponse<Category>>(
    `/api/v1/admin/categories/${encodeURIComponent(id)}`, data,
  );
  return response.data.data;
}

export async function deleteAdminCategory(id: string) {
  const response = await axiosClientWithAuth.delete<ApiResponse<Category>>(
    `/api/v1/admin/categories/${encodeURIComponent(id)}`,
  );
  return response.data.data;
}

async function fetchPublicCategoryPage(params: AllCategoriesRequest) {
  const response = await axiosClient.post<ApiResponse<PaginationResponse<Category>>>(
    "/api/v1/categories/all", params, { timeout: 5000 },
  );
  return response.data.data;
}

export function fetchPublicCategories() {
  return collectPages(pageNo => fetchPublicCategoryPage({ pageNo, pageSize: 100 }));
}

export function fetchAllAdminCategories(locale: AllCategoriesRequest["locale"], signal?: AbortSignal) {
  return collectPages(pageNo => fetchAdminCategories({ pageNo, pageSize: 100, sortBy: "name", sortDirection: "ASC", locale }, signal));
}
