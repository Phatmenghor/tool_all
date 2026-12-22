/** Request payload types for auth. */
export interface LoginCredentialsRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  fullName: string;
  password: string;
}

export interface UpdateProfileRequest {
  fullName?: string;
  avatarUrl?: string;
  coverUrl?: string;
  description?: string;
  phoneNumber?: string;
  location?: string;
  website?: string;
  jobTitle?: string;
  birthDate?: string;
}

export interface ChangePasswordRequest {
  /** Omitted when a Google-only account sets its first password. */
  currentPassword?: string;
  newPassword: string;
}
