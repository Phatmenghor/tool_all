/**
 * User Management - Async Thunks (admin)
 */
import { fetchAdminUsers, fetchAdminUserById, createAdminUser, updateAdminUser, deleteAdminUser, resetAdminUserPassword } from "@/features/users/users.service";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import {
  AllUsersRequest,
  CreateUserRequest,
  UpdateUserParams,
} from "../models/request/users-request";
import {
  AdminUserResponseModel,
  AllUsersResponseModel,
} from "../models/response/users-response";

export const fetchAllUsersService = createApiThunk<
  AllUsersResponseModel,
  AllUsersRequest
>("users/fetchAll", fetchAdminUsers,
);

export const fetchUserByIdService = createApiThunk<
  AdminUserResponseModel,
  string
>("users/fetchById", fetchAdminUserById,
);

export const createUserService = createApiThunk<
  AdminUserResponseModel,
  CreateUserRequest
>("users/create", createAdminUser,
);

export const updateUserService = createApiThunk<
  AdminUserResponseModel,
  UpdateUserParams
>("users/update", async ({ userId, userData }) =>
  updateAdminUser(userId, userData),
);

export const deleteUserService = createApiThunk<AdminUserResponseModel, string>(
  "users/delete",
  deleteAdminUser,
);

/** Resets a user's password to the default password; resolves with that default so the admin can tell the user. */
export const resetUserPasswordService = createApiThunk<string, string>(
  "users/resetPassword",
  async (id) =>
    (await resetAdminUserPassword(id)).defaultPassword,
);
