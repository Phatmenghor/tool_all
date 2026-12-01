package com.shadowtools.features.auth.controller;

import com.shadowtools.enums.user.Role;
import com.shadowtools.shared.constants.RoleConstants;
import com.shadowtools.shared.dto.ApiResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Arrays;
import java.util.List;

/** Exposes system user roles dynamically for admin dropdowns and the roles overview table. */
@RestController
@RequestMapping("/api/v1/admin/roles")
@PreAuthorize(RoleConstants.ADMIN_ONLY)
public class AdminRoleController {

    public record RoleOptionResponse(String code, String name, String authority, String description) {}

    @GetMapping
    public ResponseEntity<ApiResponse<List<RoleOptionResponse>>> getAllRoles() {
        List<RoleOptionResponse> roles = Arrays.stream(Role.values())
                .map(role -> new RoleOptionResponse(
                        role.name(),
                        switch (role) {
                            case ADMIN -> "Admin";
                            case EDITOR -> "Editor";
                            case USER -> "User";
                        },
                        role.authority(),
                        switch (role) {
                            case ADMIN -> "Full access to all dashboard modules, users, roles, and settings.";
                            case EDITOR -> "Can manage tool catalog, categories, processing jobs, and blog content.";
                            case USER -> "Standard account with access to public tools, history, and saved favorites.";
                        }
                ))
                .toList();
        return ResponseEntity.ok(ApiResponse.success("Roles retrieved successfully", roles));
    }
}
