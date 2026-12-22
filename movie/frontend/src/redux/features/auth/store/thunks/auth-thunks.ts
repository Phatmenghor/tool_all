/**
 * Auth Feature - Async Thunks
 */
import { login, logout, fetchProfile, updateProfile, changePassword } from "@/features/auth/auth.service";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import {
  ChangePasswordRequest,
  LoginCredentialsRequest,
  UpdateProfileRequest,
} from "../models/request/auth-request";
import {
  UserAuthResponseModel,
  UserResponseModel,
} from "../models/response/auth-response";

export const loginService = createApiThunk<
  UserAuthResponseModel,
  LoginCredentialsRequest
>(
  "auth/login",
  login,
  { logError: false }, // wrong password / wrong portal are normal user errors, shown as a toast
);

export const logoutService = createApiThunk<void, void>(
  "auth/logout",
  async () => { await logout(); },
);

export const getProfileService = createApiThunk<UserResponseModel, void>(
  "auth/getProfile",
  fetchProfile,
  { logError: false },
);

export const updateProfileService = createApiThunk<
  UserResponseModel,
  UpdateProfileRequest
>("auth/updateProfile", updateProfile,
);

export const changePasswordService = createApiThunk<
  UserResponseModel,
  ChangePasswordRequest
>("auth/changePassword", changePassword,
);
