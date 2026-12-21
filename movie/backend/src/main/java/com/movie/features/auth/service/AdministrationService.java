package com.movie.features.auth.service;

import com.movie.features.auth.dto.filter.UserFilterRequest;
import com.movie.features.auth.dto.request.PasswordChange;
import com.movie.features.auth.dto.request.ProfileUpdate;
import com.movie.features.auth.dto.request.UserCreate;
import com.movie.features.auth.dto.request.UserUpdate;
import com.movie.features.auth.dto.response.PasswordResetResponse;
import com.movie.features.auth.dto.response.UserResponse;
import com.movie.security.Security;
import com.movie.shared.dto.PaginationResponse;

import java.util.UUID;

/** Administration of user accounts and the signed-in user's own profile. */
public interface AdministrationService {
    PaginationResponse<UserResponse> searchUsers(UserFilterRequest filter);

    UserResponse getUser(UUID id);

    UserResponse createUser(UserCreate body, Security.Principal actor);

    UserResponse updateUser(UUID id, UserUpdate body, Security.Principal actor);

    UserResponse deleteUser(UUID id, Security.Principal actor);

    PasswordResetResponse resetPassword(UUID id, Security.Principal actor);

    UserResponse revokeSessions(UUID id, Security.Principal actor);

    UserResponse profile(Security.Principal actor);

    UserResponse updateProfile(ProfileUpdate body, Security.Principal actor);

    UserResponse changePassword(PasswordChange body, Security.Principal actor);
}
