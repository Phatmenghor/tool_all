/** Request payload types for users. */
import { BaseGetAllRequest } from "@/utils/common/get-all-request";

export interface AllUsersRequest extends BaseGetAllRequest {
  role?: string;
  status?: string;
  authProvider?: string;
}

export interface CreateUserRequest {
  email: string;
  fullName: string;
  password: string;
  role: string;
  description?: string;
  jobTitle?: string;
  location?: string;
  phoneNumber?: string;
  website?: string;
  birthDate?: string;
}

export interface UpdateUserRequest {
  fullName?: string;
  role?: string;
  status?: string;
  description?: string;
  jobTitle?: string;
  location?: string;
  phoneNumber?: string;
  website?: string;
  birthDate?: string;
}

export interface UpdateUserParams {
  userId: string;
  userData: UpdateUserRequest;
}
