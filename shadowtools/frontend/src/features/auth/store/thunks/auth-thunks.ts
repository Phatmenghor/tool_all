/* Auth feature: Redux thunks over the auth service. */
import { createApiThunk } from "@/utils/axios/apiWrapper";
import * as api from "../../services/auth.service";
import type { ChangePasswordRequest, LoginCredentialsRequest, RegisterRequest, UpdateProfileRequest } from "../models/request/auth-request";
import type { UserAuthResponseModel, UserResponseModel } from "../models/response/auth-response";

// wrong password / wrong portal are normal user errors, shown as a toast (no console log)
export const loginService = createApiThunk<UserAuthResponseModel, LoginCredentialsRequest>("auth/login", api.login, { logError: false });

export const googleLoginService = createApiThunk<UserAuthResponseModel, string>("auth/googleLogin", api.googleLogin, { logError: false });

export const registerService = createApiThunk<UserResponseModel, RegisterRequest>("auth/register", api.register);

export const logoutService = createApiThunk<void, void>("auth/logout", () => api.logout());

export const getProfileService = createApiThunk<UserResponseModel, void>("auth/getProfile", () => api.fetchProfile(), { logError: false });

export const updateProfileService = createApiThunk<UserResponseModel, UpdateProfileRequest>("auth/updateProfile", api.updateProfile);

export const changePasswordService = createApiThunk<void, ChangePasswordRequest>("auth/changePassword", api.changePassword);
