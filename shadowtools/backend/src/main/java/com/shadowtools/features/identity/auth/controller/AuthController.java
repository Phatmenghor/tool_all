package com.shadowtools.features.identity.auth.controller;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.features.identity.auth.dto.request.GoogleLoginRequest;
import com.shadowtools.features.identity.auth.dto.request.LoginRequest;
import com.shadowtools.features.identity.auth.dto.response.LoginResponse;
import com.shadowtools.features.identity.auth.dto.request.RefreshTokenRequest;
import com.shadowtools.features.identity.auth.dto.request.RegisterRequest;
import com.shadowtools.features.identity.auth.dto.response.UserResponse;
import com.shadowtools.features.identity.auth.service.AuthService;
import com.shadowtools.shared.dto.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Exposes registration, sign-in and session renewal and termination. */
@RestController
@RequestMapping(ApiPaths.AUTH)
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<LoginResponse>> login(
            @Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(
                ApiResponse.success("Login successful", authService.login(request)));
    }

    @PostMapping("/google")
    public ResponseEntity<ApiResponse<LoginResponse>> google(
            @Valid @RequestBody GoogleLoginRequest request) {
        return ResponseEntity.ok(
                ApiResponse.success("Login successful", authService.googleLogin(request)));
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<UserResponse>> register(
            @Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Registration successful", authService.register(request)));
    }

    /** Renews the session and returns replacement credentials. */
    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<LoginResponse>> refresh(
            @Valid @RequestBody RefreshTokenRequest request) {
        return ResponseEntity.ok(
                ApiResponse.success("Token refreshed successfully", authService.refresh(request)));
    }

    /** Revokes the available session credentials. */
    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout() {
        authService.logout();
        return ResponseEntity.ok(ApiResponse.success("Logged out successfully"));
    }
}
