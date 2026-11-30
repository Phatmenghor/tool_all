export interface UserResponseModel {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
  plan: "FREE" | "PRO" | "BUSINESS";
  role: "ADMIN" | "EDITOR" | "USER";
  status: "ACTIVE" | "INACTIVE";
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface UserAuthResponseModel {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: UserResponseModel;
}
