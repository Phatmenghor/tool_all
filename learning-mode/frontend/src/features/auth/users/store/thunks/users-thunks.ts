/* User management (admin): Redux thunks over the users service. */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import * as api from "../../services/users.service";
import type { AllUsersRequest, CreateUserRequest, UpdateUserParams } from "../models/request/users-request";
import type { AdminUserResponseModel, AllUsersResponseModel } from "../models/response/users-response";

export const fetchAllUsersService = createApiThunk<AllUsersResponseModel, AllUsersRequest>("users/fetchAll", api.fetchAllUsers);

export const fetchUserByIdService = createApiThunk<AdminUserResponseModel, string>("users/fetchById", api.fetchUserById);

export const createUserService = createApiThunk<AdminUserResponseModel, CreateUserRequest>("users/create", api.createUser);

export const updateUserService = createApiThunk<AdminUserResponseModel, UpdateUserParams>("users/update", api.updateUser);

export const deleteUserService = createApiThunk<AdminUserResponseModel, string>("users/delete", api.deleteUser);

export const resetUserPasswordService = createApiThunk<string, string>("users/resetPassword", api.resetUserPassword);
