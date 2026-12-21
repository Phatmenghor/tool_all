package com.shadowtools.features.auth.controller;

import com.shadowtools.features.auth.dto.UserDtos.UserFilterRequest;
import com.shadowtools.features.auth.dto.UserDtos.UserCreateRequest;
import com.shadowtools.features.auth.dto.UserDtos.UserResponse;
import com.shadowtools.features.auth.dto.UserDtos.UserUpdateRequest;
import com.shadowtools.features.auth.dto.UserDtos.ResetPasswordResponse;
import com.shadowtools.features.auth.service.UserService;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/** Exposes account administration endpoints. */
@RestController
@RequestMapping("/api/v1/admin/users")
@RequiredArgsConstructor
@PreAuthorize(Access.ADMIN)
public class AdminUserController {

    private final UserService userService;

    @PostMapping("/all")
    public ResponseEntity<ApiResponse<PaginationResponse<UserResponse>>> getAll(
            @Valid @RequestBody UserFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Users retrieved successfully", userService.getAllUsers(filter)));
    }

    @GetMapping("/{id}")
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

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<UserResponse>> update(
            @PathVariable UUID id, @Valid @RequestBody UserUpdateRequest request) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "User updated successfully", userService.updateUser(id, request)));
    }

    @DeleteMapping("/{id}")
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
