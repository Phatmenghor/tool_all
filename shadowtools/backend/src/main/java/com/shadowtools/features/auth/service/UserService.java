package com.shadowtools.features.auth.service;

import com.shadowtools.features.auth.dto.UserDtos.ResetPasswordResponse;
import com.shadowtools.features.auth.dto.UserDtos.UserFilterRequest;
import com.shadowtools.features.auth.dto.UserDtos.PasswordChangeRequest;
import com.shadowtools.features.auth.dto.UserDtos.UserCreateRequest;
import com.shadowtools.features.auth.dto.UserDtos.UserResponse;
import com.shadowtools.features.auth.dto.UserDtos.ProfileUpdateRequest;
import com.shadowtools.features.auth.dto.UserDtos.UserUpdateRequest;
import com.shadowtools.shared.dto.PaginationResponse;
import java.util.UUID;

/** Defines account administration and self-service profile operations. */
public interface UserService {

    PaginationResponse<UserResponse> getAllUsers(UserFilterRequest filter);

    UserResponse getUserById(UUID id);

    UserResponse createUser(UserCreateRequest request);

    UserResponse updateUser(UUID id, UserUpdateRequest request);

    /** Sets a new password through an administrator operation. */
    ResetPasswordResponse resetPassword(UUID id);

    /** Soft-deletes the target account, subject to account protection rules. */
    UserResponse deleteUser(UUID id);

    UserResponse getProfile();

    UserResponse updateProfile(ProfileUpdateRequest request);

    /** Checks the existing credential before changing the signed-in user's password. */
    void changePassword(PasswordChangeRequest request);
}
