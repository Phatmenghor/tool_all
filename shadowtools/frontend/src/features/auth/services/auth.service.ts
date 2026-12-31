/* Auth API: login, Google login, register, logout, profile and password change. */
import { axiosClient, axiosClientWithAuth } from "@/utils/axios";
import type {
  ChangePasswordRequest,
  LoginCredentialsRequest,
  RegisterRequest,
  UpdateProfileRequest,
} from "../store/models/request/auth-request";
import type { UserAuthResponseModel, UserResponseModel } from "../store/models/response/auth-response";

const AUTH = "/api/v1/auth";
const PROFILE = "/api/v1/users/profile";

/** Signs in with email/username and password. */
export async function login(credentials: LoginCredentialsRequest): Promise<UserAuthResponseModel> {
  return (await axiosClient.post(`${AUTH}/login`, credentials)).data.data;
}

/** Continue with Google: exchanges the Google ID token for the same session as a normal login. */
export async function googleLogin(idToken: string): Promise<UserAuthResponseModel> {
  return (await axiosClient.post(`${AUTH}/google`, { idToken })).data.data;
}

/** Creates an account. */
export async function register(data: RegisterRequest): Promise<UserResponseModel> {
  return (await axiosClient.post(`${AUTH}/register`, data)).data.data;
}

/** Ends the session on the server. */
export async function logout(): Promise<void> {
  await axiosClientWithAuth.post(`${AUTH}/logout`);
}

/** The signed-in user's profile. */
export async function fetchProfile(): Promise<UserResponseModel> {
  return (await axiosClientWithAuth.get(PROFILE)).data.data;
}

/** Saves profile changes. */
export async function updateProfile(data: UpdateProfileRequest): Promise<UserResponseModel> {
  return (await axiosClientWithAuth.put(PROFILE, data)).data.data;
}

/** Changes the password. */
export async function changePassword(data: ChangePasswordRequest): Promise<void> {
  await axiosClientWithAuth.post("/api/v1/users/change-password", data);
}
