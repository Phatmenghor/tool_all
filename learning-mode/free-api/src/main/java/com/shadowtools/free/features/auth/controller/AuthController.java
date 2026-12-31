package com.shadowtools.free.features.auth.controller;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.auth.dto.request.ChangePasswordRequest;
import com.shadowtools.free.features.auth.dto.request.ForgotPasswordRequest;
import com.shadowtools.free.features.auth.dto.request.LoginRequest;
import com.shadowtools.free.features.auth.dto.request.ProfileRequest;
import com.shadowtools.free.features.auth.dto.request.RefreshRequest;
import com.shadowtools.free.features.auth.dto.request.RegisterRequest;
import com.shadowtools.free.features.auth.dto.request.ResetPasswordRequest;
import com.shadowtools.free.features.auth.dto.response.PasswordResetResponse;
import com.shadowtools.free.features.auth.dto.response.TokenResponse;
import com.shadowtools.free.features.auth.service.AccountService;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Practice sign-in for the users inside a sandbox; every route needs the sandbox's API key. */
@RestController
@RequestMapping(ApiPaths.AUTH)
@RequiredArgsConstructor
public class AuthController {

    private final AccountService service;

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<ObjectNode>> register(@Valid @RequestBody RegisterRequest body, HttpServletRequest request) {
        return ApiResponse.ok(service.register(request, body), 201, "User registered successfully");
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<TokenResponse>> login(@RequestBody LoginRequest body, HttpServletRequest request) {
        return ApiResponse.ok(service.login(request, body), 200, "Login successful");
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(HttpServletRequest request) {
        service.logout(request);

        return ApiResponse.ok(null, 200, "Logout successful");
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<TokenResponse>> refresh(@RequestBody RefreshRequest body, HttpServletRequest request) {
        return ApiResponse.ok(service.refresh(request, body), 200, "Token refreshed successfully");
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<ObjectNode>> me(HttpServletRequest request) {
        return ApiResponse.ok(service.me(request), 200, "Profile retrieved successfully");
    }

    @PutMapping("/profile")
    public ResponseEntity<ApiResponse<ObjectNode>> putProfile(@Valid @RequestBody ProfileRequest body, HttpServletRequest request) {
        return ApiResponse.ok(service.updateProfile(request, body), 200, "Profile updated successfully");
    }

    @PatchMapping("/profile")
    public ResponseEntity<ApiResponse<ObjectNode>> patchProfile(@Valid @RequestBody ProfileRequest body, HttpServletRequest request) {
        return ApiResponse.ok(service.updateProfile(request, body), 200, "Profile updated successfully");
    }

    @PostMapping("/change-password")
    public ResponseEntity<ApiResponse<Void>> changePassword(@RequestBody ChangePasswordRequest body, HttpServletRequest request) {
        service.changePassword(request, body);

        return ApiResponse.ok(null, 200, "Password changed successfully");
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<ApiResponse<PasswordResetResponse>> forgotPassword(@RequestBody ForgotPasswordRequest body, HttpServletRequest request) {
        return ApiResponse.ok(service.forgotPassword(request, body), 200, "Reset token issued successfully");
    }

    @PostMapping("/reset-password")
    public ResponseEntity<ApiResponse<Void>> resetPassword(@RequestBody ResetPasswordRequest body, HttpServletRequest request) {
        service.resetPassword(request, body);

        return ApiResponse.ok(null, 200, "Password reset successfully");
    }
}
