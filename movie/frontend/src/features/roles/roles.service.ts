import type { ApiResponse, PaginationResponse } from "@/lib/api-contract";
import type { RoleModel, AllRolesRequest, RolePayload } from "./roles.model";
import { axiosClientWithAuth } from "@/utils/axios";

/** Loads a page of roles for the admin list. */
export async function fetchAdminRoles(params: AllRolesRequest, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.post<ApiResponse<PaginationResponse<RoleModel>>>(
    "/api/v1/admin/roles/all",
    params,
    { signal },
  );
  return response.data.data;
}

/** Loads role details by ID. */
export async function fetchAdminRoleById(id: string, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.get<ApiResponse<RoleModel>>(
    `/api/v1/admin/roles/${encodeURIComponent(id)}`,
    { signal },
  );
  return response.data.data;
}

/** Creates a new role. */
export async function createAdminRole(data: RolePayload) {
  const response = await axiosClientWithAuth.post<ApiResponse<RoleModel>>(
    "/api/v1/admin/roles",
    data,
  );
  return response.data.data;
}

/** Updates a role by ID. */
export async function updateAdminRole(id: string, data: RolePayload) {
  const response = await axiosClientWithAuth.put<ApiResponse<RoleModel>>(
    `/api/v1/admin/roles/${encodeURIComponent(id)}`,
    data,
  );
  return response.data.data;
}

/** Deletes a role by ID. */
export async function deleteAdminRole(id: string) {
  const response = await axiosClientWithAuth.delete<ApiResponse<RoleModel>>(
    `/api/v1/admin/roles/${encodeURIComponent(id)}`,
  );
  return response.data.data;
}

/** Loads the unpaginated list of roles. */
export async function fetchAdminRolesList() {
  const response = await axiosClientWithAuth.get<ApiResponse<RoleModel[]>>(
    "/api/v1/admin/roles",
  );
  return response.data.data;
}
