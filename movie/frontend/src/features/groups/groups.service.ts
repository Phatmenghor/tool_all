import type { ApiResponse, PaginationResponse } from "@/lib/api-contract";
import type { Group, AllGroupsRequest, GroupRequest } from "./groups.model";
import { collectPages } from "@/features/shared/collect-pages";
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";

/** Loads a page of groups for the admin list. */
export async function fetchAdminGroups(params: AllGroupsRequest, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.post<ApiResponse<PaginationResponse<Group>>>(
    "/api/v1/admin/groups/all",
    params,
    { signal },
  );
  return response.data.data;
}

/** Loads group details by ID. */
export async function fetchAdminGroupById(id: string, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.get<ApiResponse<Group>>(
    `/api/v1/admin/groups/${encodeURIComponent(id)}`,
    { signal },
  );
  return response.data.data;
}

/** Creates a new group. */
export async function createAdminGroup(data: GroupRequest) {
  const response = await axiosClientWithAuth.post<ApiResponse<Group>>(
    "/api/v1/admin/groups",
    data,
  );
  return response.data.data;
}

/** Updates a group by ID. */
export async function updateAdminGroup(id: string, data: GroupRequest) {
  const response = await axiosClientWithAuth.put<ApiResponse<Group>>(
    `/api/v1/admin/groups/${encodeURIComponent(id)}`,
    data,
  );
  return response.data.data;
}

/** Deletes a group by ID. */
export async function deleteAdminGroup(id: string) {
  const response = await axiosClientWithAuth.delete<ApiResponse<Group>>(
    `/api/v1/admin/groups/${encodeURIComponent(id)}`,
  );
  return response.data.data;
}

async function fetchPublicGroupPage(params: AllGroupsRequest) {
  const response = await axiosClient.post<ApiResponse<PaginationResponse<Group>>>(
    "/api/v1/groups/all",
    params,
    { timeout: 5000 },
  );
  return response.data.data;
}

/** Collects all public groups across catalog pages. */
export function fetchPublicGroups() {
  return collectPages(pageNo => fetchPublicGroupPage({ pageNo, pageSize: 100 }));
}

/** Loads all groups in name order for the requested locale. */
export function fetchAllAdminGroups(locale: AllGroupsRequest["locale"], signal?: AbortSignal) {
  return collectPages(pageNo =>
    fetchAdminGroups(
      { pageNo, pageSize: 100, sortBy: "name", sortDirection: "ASC", locale },
      signal,
    ),
  );
}
