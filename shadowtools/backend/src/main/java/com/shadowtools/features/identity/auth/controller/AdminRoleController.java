package com.shadowtools.features.identity.auth.controller;

import com.shadowtools.shared.constants.PathSegments;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.shared.dto.SearchFilterRequest;
import com.shadowtools.features.identity.auth.dto.request.RoleRequest;
import com.shadowtools.features.identity.auth.dto.response.RoleResponse;
import com.shadowtools.features.identity.auth.service.RoleService;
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

import java.util.List;
import java.util.UUID;

/** Exposes role management to administrators. */
@RestController
@RequestMapping(ApiPaths.ADMIN_ROLES)
@RequiredArgsConstructor
public class AdminRoleController {

    private final RoleService roleService;

    /** Paged + searchable list for the Roles table (the plain GET below feeds dropdowns). */
    @PostMapping(PathSegments.ALL)
    public ResponseEntity<ApiResponse<PaginationResponse<RoleResponse>>> search(
            @Valid @RequestBody SearchFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success("Roles retrieved successfully", roleService.search(filter)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<RoleResponse>>> getAll() {
        return ResponseEntity.ok(
                ApiResponse.success("Roles retrieved successfully", roleService.getAll()));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<RoleResponse>> create(
            @Valid @RequestBody RoleRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Role created successfully", roleService.create(request)));
    }

    @PutMapping(PathSegments.ID)
    public ResponseEntity<ApiResponse<RoleResponse>> update(
            @PathVariable UUID id, @Valid @RequestBody RoleRequest request) {
        return ResponseEntity.ok(
                ApiResponse.success("Role updated successfully", roleService.update(id, request)));
    }

    @DeleteMapping(PathSegments.ID)
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable UUID id) {
        roleService.delete(id);
        return ResponseEntity.ok(ApiResponse.success("Role deleted successfully"));
    }
}
