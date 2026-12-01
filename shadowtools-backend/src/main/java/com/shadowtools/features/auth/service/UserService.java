package com.shadowtools.features.auth.service;

import com.shadowtools.features.auth.dto.filter.UserFilterRequest;
import com.shadowtools.features.auth.dto.request.PasswordChangeRequest;
import com.shadowtools.features.auth.dto.request.UserCreateRequest;
import com.shadowtools.features.auth.dto.response.UserResponse;
import com.shadowtools.features.auth.dto.update.ProfileUpdateRequest;
import com.shadowtools.features.auth.dto.update.UserUpdateRequest;
import com.shadowtools.shared.dto.PaginationResponse;

import java.util.UUID;

public interface UserService {
    PaginationResponse<UserResponse> getAllUsers(UserFilterRequest filter);
    UserResponse getUserById(UUID id);
    UserResponse createUser(UserCreateRequest request);
    UserResponse updateUser(UUID id, UserUpdateRequest request);
    UserResponse deleteUser(UUID id);

    /** Sets the user's password to the configured default and returns it (admin action). */
    String resetPassword(UUID id);
    UserResponse getProfile();
    UserResponse updateProfile(ProfileUpdateRequest request);
    void changePassword(PasswordChangeRequest request);
}
