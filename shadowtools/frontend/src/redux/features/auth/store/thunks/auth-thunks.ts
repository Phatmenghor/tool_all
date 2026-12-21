/**
 * Auth Feature - Async Thunks
 */
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import {
  ChangePasswordRequest,
  LoginCredentialsRequest,
  RegisterRequest,
  UpdateProfileRequest,
} from "../models/request/auth-request";
import { UserAuthResponseModel, UserResponseModel } from "../models/response/auth-response";

export const loginService = createApiThunk<UserAuthResponseModel, LoginCredentialsRequest>(
  "auth/login",
  async (credentials) => {
    const response = await axiosClient.post("/api/v1/auth/login", credentials);
    return response.data.data;
  },
  { logError: false } // wrong password / wrong portal are normal user errors, shown as a toast
);

/** Continue with Google: exchanges the Google ID token (credential) for the same session as a normal login. */
export const googleLoginService = createApiThunk<UserAuthResponseModel, string>(
  "auth/googleLogin",
  async (idToken) => {
    const response = await axiosClient.post("/api/v1/auth/google", { idToken });
    return response.data.data;
  },
  { logError: false }
);

export const registerService = createApiThunk<UserResponseModel, RegisterRequest>(
  "auth/register",
  async (data) => {
    const response = await axiosClient.post("/api/v1/auth/register", data);
    return response.data.data;
  }
);

export const logoutService = createApiThunk<void, void>("auth/logout", async () => {
  await axiosClientWithAuth.post("/api/v1/auth/logout");
});

export const getProfileService = createApiThunk<UserResponseModel, void>(
  "auth/getProfile",
  async () => {
    const response = await axiosClientWithAuth.get("/api/v1/users/profile");
    return response.data.data;
  },
  { logError: false }
);

export const updateProfileService = createApiThunk<UserResponseModel, UpdateProfileRequest>(
  "auth/updateProfile",
  async (data) => {
    const response = await axiosClientWithAuth.put("/api/v1/users/profile", data);
    return response.data.data;
  }
);

export const changePasswordService = createApiThunk<void, ChangePasswordRequest>(
  "auth/changePassword",
  async (data) => {
    await axiosClientWithAuth.post("/api/v1/users/change-password", data);
  }
);
