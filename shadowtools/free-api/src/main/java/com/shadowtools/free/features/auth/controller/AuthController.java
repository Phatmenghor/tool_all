package com.shadowtools.free.features.auth.controller;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.auth.service.impl.AccountService;
import com.shadowtools.free.shared.dto.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {
    private final AccountService service;

    @PostMapping("/register")
    @Operation(operationId = "post_api_v1_auth_register")
    public ResponseEntity<? extends ApiResponse<?>> register(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("auth/register", body, request);
    }

    @PostMapping("/login")
    @Operation(operationId = "post_api_v1_auth_login")
    public ResponseEntity<? extends ApiResponse<?>> login(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("auth/login", body, request);
    }

    @PostMapping("/logout")
    @Operation(operationId = "post_api_v1_auth_logout")
    public ResponseEntity<? extends ApiResponse<?>> logout(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("auth/logout", body, request);
    }

    @PostMapping("/refresh")
    @Operation(operationId = "post_api_v1_auth_refresh")
    public ResponseEntity<? extends ApiResponse<?>> refresh(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("auth/refresh", body, request);
    }

    @GetMapping("/me")
    @Operation(operationId = "get_api_v1_auth_me")
    public ResponseEntity<? extends ApiResponse<?>> me(HttpServletRequest request) {
        return service.execute("auth/me", null, request);
    }

    @PutMapping("/profile")
    @Operation(operationId = "put_api_v1_auth_profile")
    public ResponseEntity<? extends ApiResponse<?>> putProfile(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("auth/profile", body, request);
    }

    @PatchMapping("/profile")
    @Operation(operationId = "patch_api_v1_auth_profile")
    public ResponseEntity<? extends ApiResponse<?>> patchProfile(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("auth/profile", body, request);
    }

    @PostMapping("/change-password")
    @Operation(operationId = "post_api_v1_auth_change_password")
    public ResponseEntity<? extends ApiResponse<?>> changePassword(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("auth/change-password", body, request);
    }

    @PostMapping("/forgot-password")
    @Operation(operationId = "post_api_v1_auth_forgot_password")
    public ResponseEntity<? extends ApiResponse<?>> forgotPassword(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("auth/forgot-password", body, request);
    }

    @PostMapping("/reset-password")
    @Operation(operationId = "post_api_v1_auth_reset_password")
    public ResponseEntity<? extends ApiResponse<?>> resetPassword(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("auth/reset-password", body, request);
    }
}
