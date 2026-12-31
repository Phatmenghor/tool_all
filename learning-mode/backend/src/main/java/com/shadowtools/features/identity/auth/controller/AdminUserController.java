package com.shadowtools.features.identity.auth.controller;

import com.shadowtools.shared.constants.PathSegments;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.features.identity.auth.dto.response.ResetPasswordResponse;
import com.shadowtools.features.identity.auth.dto.request.UserCreateRequest;
import com.shadowtools.features.identity.auth.dto.filter.UserFilterRequest;
import com.shadowtools.features.identity.auth.dto.response.UserResponse;
import com.shadowtools.features.identity.auth.dto.request.UserUpdateRequest;
import com.shadowtools.features.identity.auth.service.UserService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Exposes account administration endpoints. */
@RestController
@RequestMapping(ApiPaths.ADMIN_USERS)
@RequiredArgsConstructor
public class AdminUserController {

    private final UserService userService;

    @PostMapping(PathSegments.ALL)
    public ResponseEntity<ApiResponse<PaginationResponse<UserResponse>>> getAll(
            @Valid @RequestBody UserFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Users retrieved successfully", userService.getAllUsers(filter)));
    }

    @GetMapping(PathSegments.ID)
    public ResponseEntity<ApiResponse<UserResponse>> getById(@PathVariable UUID id) {
        return ResponseEntity.ok(
                ApiResponse.success("User retrieved successfully", userService.getUserById(id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<UserResponse>> create(
            @Valid @RequestBody UserCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "User created successfully", userService.createUser(request)));
    }

    @PutMapping(PathSegments.ID)
    public ResponseEntity<ApiResponse<UserResponse>> update(
            @PathVariable UUID id, @Valid @RequestBody UserUpdateRequest request) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "User updated successfully", userService.updateUser(id, request)));
    }

    @DeleteMapping(PathSegments.ID)
    public ResponseEntity<ApiResponse<UserResponse>> delete(@PathVariable UUID id) {
        return ResponseEntity.ok(
                ApiResponse.success("User deleted successfully", userService.deleteUser(id)));
    }

    /** Resets the user's password to the default password (shown once to the admin). */
    @PostMapping("/{id}/reset-password")
    public ResponseEntity<ApiResponse<ResetPasswordResponse>> resetPassword(@PathVariable UUID id) {
        return ResponseEntity.ok(
                ApiResponse.success("Password reset successfully", userService.resetPassword(id)));
    }
}
