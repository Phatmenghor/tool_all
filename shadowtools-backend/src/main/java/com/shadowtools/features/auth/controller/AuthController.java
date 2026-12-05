package com.shadowtools.features.auth.controller;

import com.shadowtools.features.auth.dto.request.GoogleLoginRequest;
import com.shadowtools.features.auth.dto.request.LoginRequest;
import com.shadowtools.features.auth.dto.request.RefreshTokenRequest;
import com.shadowtools.features.auth.dto.request.RegisterRequest;
import com.shadowtools.features.auth.dto.response.LoginResponse;
import com.shadowtools.features.auth.dto.response.UserResponse;
import com.shadowtools.features.auth.service.AuthService;
import com.shadowtools.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
@Slf4j
public class AuthController {

    private final AuthService authService;

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<LoginResponse>> login(@Valid @RequestBody LoginRequest request) {
        log.info("Endpoint: login");
        return ResponseEntity.ok(ApiResponse.success("Login successful", authService.login(request)));
    }

    @PostMapping("/google")
    public ResponseEntity<ApiResponse<LoginResponse>> google(@Valid @RequestBody GoogleLoginRequest request) {
        log.info("Endpoint: google login");
        return ResponseEntity.ok(ApiResponse.success("Login successful", authService.googleLogin(request)));
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<UserResponse>> register(@Valid @RequestBody RegisterRequest request) {
        log.info("Endpoint: register - email={}", request.getEmail());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Registration successful", authService.register(request)));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<LoginResponse>> refresh(@Valid @RequestBody RefreshTokenRequest request) {
        return ResponseEntity.ok(ApiResponse.success("Token refreshed successfully", authService.refresh(request)));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        authService.logout(header != null && header.startsWith("Bearer ") ? header.substring(7) : null);
        return ResponseEntity.ok(ApiResponse.success("Logged out successfully"));
    }
}
