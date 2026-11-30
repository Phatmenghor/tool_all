/**
 * User Management - Async Thunks (admin)
 */
import { axiosClientWithAuth } from "@/utils/axios";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import { AllUsersRequest, CreateUserRequest, UpdateUserParams } from "../models/request/users-request";
import { AdminUserResponseModel, AllUsersResponseModel } from "../models/response/users-response";

const BASE = "/api/v1/admin/users";

export const fetchAllUsersService = createApiThunk<AllUsersResponseModel, AllUsersRequest>(
  "users/fetchAll",
  async (params) => (await axiosClientWithAuth.post(`${BASE}/all`, params)).data.data
);

export const fetchUserByIdService = createApiThunk<AdminUserResponseModel, string>(
  "users/fetchById",
  async (id) => (await axiosClientWithAuth.get(`${BASE}/${id}`)).data.data
);

export const createUserService = createApiThunk<AdminUserResponseModel, CreateUserRequest>(
  "users/create",
  async (data) => (await axiosClientWithAuth.post(BASE, data)).data.data
);

export const updateUserService = createApiThunk<AdminUserResponseModel, UpdateUserParams>(
  "users/update",
  async ({ userId, userData }) => (await axiosClientWithAuth.put(`${BASE}/${userId}`, userData)).data.data
);

export const deleteUserService = createApiThunk<AdminUserResponseModel, string>(
  "users/delete",
  async (id) => (await axiosClientWithAuth.delete(`${BASE}/${id}`)).data.data
);
