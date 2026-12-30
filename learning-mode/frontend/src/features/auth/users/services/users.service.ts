/* Admin users API: list, detail, create, update, delete, reset password. */
import { axiosClientWithAuth } from "@/utils/axios";
import type { AllUsersRequest, CreateUserRequest, UpdateUserParams } from "../store/models/request/users-request";
import type { AdminUserResponseModel, AllUsersResponseModel } from "../store/models/response/users-response";

const API = "/api/v1/admin/users";

/** One page of users. */
export async function fetchAllUsers(params: AllUsersRequest): Promise<AllUsersResponseModel> {
  return (await axiosClientWithAuth.post(`${API}/all`, params)).data.data;
}

/** One user by id. */
export async function fetchUserById(id: string): Promise<AdminUserResponseModel> {
  return (await axiosClientWithAuth.get(`${API}/${id}`)).data.data;
}

/** Creates a user. */
export async function createUser(data: CreateUserRequest): Promise<AdminUserResponseModel> {
  return (await axiosClientWithAuth.post(API, data)).data.data;
}

/** Updates a user. */
export async function updateUser({ userId, userData }: UpdateUserParams): Promise<AdminUserResponseModel> {
  return (await axiosClientWithAuth.put(`${API}/${userId}`, userData)).data.data;
}

/** Deletes a user. */
export async function deleteUser(id: string): Promise<AdminUserResponseModel> {
  return (await axiosClientWithAuth.delete(`${API}/${id}`)).data.data;
}

/** Resets the password to the default one; resolves with that default so the admin can tell the user. */
export async function resetUserPassword(id: string): Promise<string> {
  return (await axiosClientWithAuth.post(`${API}/${id}/reset-password`)).data.data.defaultPassword;
}
