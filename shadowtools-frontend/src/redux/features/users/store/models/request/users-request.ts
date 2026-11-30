import { BaseGetAllRequest } from "@/utils/common/get-all-request";

export interface AllUsersRequest extends BaseGetAllRequest {
  role?: string;
  status?: string;
}

export interface CreateUserRequest {
  email: string;
  displayName: string;
  password: string;
  role: string;
  plan?: string;
}

export interface UpdateUserRequest {
  displayName?: string;
  role?: string;
  plan?: string;
  status?: string;
}

export interface UpdateUserParams {
  userId: string;
  userData: UpdateUserRequest;
}
