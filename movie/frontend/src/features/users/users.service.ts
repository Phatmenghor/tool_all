import type { ApiResponse } from "@/lib/api-contract";
import type {
  AllUsersRequest,
  CreateUserRequest,
  UpdateUserRequest,
} from "@/redux/features/users/store/models/request/users-request";
import type {
  AdminUserResponseModel,
  AllUsersResponseModel,
} from "@/redux/features/users/store/models/response/users-response";
import { axiosClientWithAuth } from "@/utils/axios";

/** Loads a page of users for the admin list. */
export async function fetchAdminUsers(params: AllUsersRequest, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.post<ApiResponse<AllUsersResponseModel>>(
    "/api/v1/admin/users/all",
    params,
    { signal },
  );
  return response.data.data;
}

/** Loads user details by ID. */
export async function fetchAdminUserById(id: string, signal?: AbortSignal) {
  const response = await axiosClientWithAuth.get<ApiResponse<AdminUserResponseModel>>(
    `/api/v1/admin/users/${encodeURIComponent(id)}`,
    { signal },
  );
  return response.data.data;
}

/** Creates a new user. */
export async function createAdminUser(data: CreateUserRequest) {
  const response = await axiosClientWithAuth.post<ApiResponse<AdminUserResponseModel>>(
    "/api/v1/admin/users",
    data,
  );
  return response.data.data;
}

/** Updates a user by ID. */
export async function updateAdminUser(id: string, data: UpdateUserRequest) {
  const response = await axiosClientWithAuth.put<ApiResponse<AdminUserResponseModel>>(
    `/api/v1/admin/users/${encodeURIComponent(id)}`,
    data,
  );
  return response.data.data;
}

/** Deletes a user by ID. */
export async function deleteAdminUser(id: string) {
  const response = await axiosClientWithAuth.delete<ApiResponse<AdminUserResponseModel>>(
    `/api/v1/admin/users/${encodeURIComponent(id)}`,
  );
  return response.data.data;
}

/** Resets the user's password and returns the default password. */
export async function resetAdminUserPassword(id: string) {
  const response = await axiosClientWithAuth.post<ApiResponse<{ defaultPassword: string }>>(
    `/api/v1/admin/users/${encodeURIComponent(id)}/reset-password`,
  );
  return response.data.data;
}
