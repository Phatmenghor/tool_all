package com.movie.features.auth.controller;

import com.movie.features.auth.dto.filter.UserFilterRequest;
import com.movie.features.auth.dto.request.UserCreate;
import com.movie.features.auth.dto.request.UserUpdate;
import com.movie.features.auth.dto.response.PasswordResetResponse;
import com.movie.features.auth.dto.response.UserResponse;
import com.movie.features.auth.service.AdministrationService;
import com.movie.security.Security;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.constant.ApiPaths;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping(ApiPaths.ADMIN_USERS)
@RequiredArgsConstructor
public class AdminUserController {
    private final AdministrationService service;

    @PostMapping(ApiPaths.ALL)
    public ApiResponse<PaginationResponse<UserResponse>> search(
            @Valid @RequestBody UserFilterRequest filter) {
        return ApiResponse.success("Users retrieved successfully", service.searchUsers(filter));
    }

    @GetMapping(ApiPaths.ID)
    public ApiResponse<UserResponse> get(@PathVariable UUID id) {
        return ApiResponse.success("User retrieved successfully", service.getUser(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UserResponse> create(
            @Valid @RequestBody UserCreate body,
            @AuthenticationPrincipal Security.Principal actor) {
        return ApiResponse.success("User created successfully", service.createUser(body, actor));
    }

    @PutMapping(ApiPaths.ID)
    public ApiResponse<UserResponse> update(
            @PathVariable UUID id,
            @Valid @RequestBody UserUpdate body,
            @AuthenticationPrincipal Security.Principal actor) {
        return ApiResponse.success(
                "User updated successfully", service.updateUser(id, body, actor));
    }

    @DeleteMapping(ApiPaths.ID)
    public ApiResponse<UserResponse> delete(
            @PathVariable UUID id, @AuthenticationPrincipal Security.Principal actor) {
        return ApiResponse.success("User deleted successfully", service.deleteUser(id, actor));
    }

    @PostMapping(ApiPaths.RESET_PASSWORD)
    public ResponseEntity<ApiResponse<PasswordResetResponse>> resetPassword(
            @PathVariable UUID id, @AuthenticationPrincipal Security.Principal actor) {
        return ResponseEntity.ok()
                .body(
                        ApiResponse.success(
                                "Password reset successfully", service.resetPassword(id, actor)));
    }
}
