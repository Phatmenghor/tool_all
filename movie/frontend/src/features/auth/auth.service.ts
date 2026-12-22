import type { ApiResponse } from "@/lib/api-contract";
import type {
  ChangePasswordRequest,
  LoginCredentialsRequest,
  UpdateProfileRequest,
} from "@/redux/features/auth/store/models/request/auth-request";
import type {
  UserResponseModel,
  UserAuthResponseModel,
} from "@/redux/features/auth/store/models/response/auth-response";
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";

/** Starts a session with the supplied credentials. */
export async function login(credentials: LoginCredentialsRequest) {
  const response = await axiosClient.post<ApiResponse<UserAuthResponseModel>>(
    "/api/v1/auth/login",
    credentials,
    { headers: { "X-Requested-With": "ShadowMovies" } },
  );
  return response.data.data;
}

/** Renews the session and returns the updated authentication data. */
export async function refreshSession() {
  const response = await axiosClient.post<ApiResponse<UserAuthResponseModel>>(
    "/api/v1/auth/refresh",
    null,
    { headers: { "X-Requested-With": "ShadowMovies" } },
  );
  return response.data.data;
}

/** Ends the current session. */
export async function logout() {
  const response = await axiosClientWithAuth.post<ApiResponse<null>>(
    "/api/v1/auth/logout",
    null,
    { headers: { "X-Requested-With": "ShadowMovies" } },
  );
  return response.data.data;
}

/** Loads the signed-in user's profile. */
export async function fetchProfile() {
  const response = await axiosClientWithAuth.get<ApiResponse<UserResponseModel>>(
    "/api/v1/users/profile",
  );
  return response.data.data;
}

/** Saves changes to the signed-in user's profile. */
export async function updateProfile(data: UpdateProfileRequest) {
  const response = await axiosClientWithAuth.put<ApiResponse<UserResponseModel>>(
    "/api/v1/users/profile",
    data,
  );
  return response.data.data;
}

/** Changes the signed-in user's password. */
export async function changePassword(data: ChangePasswordRequest) {
  const response = await axiosClientWithAuth.post<ApiResponse<UserResponseModel>>(
    "/api/v1/users/change-password",
    data,
  );
  return response.data.data;
}
