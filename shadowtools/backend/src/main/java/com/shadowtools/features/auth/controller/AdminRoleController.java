package com.shadowtools.features.auth.controller;

import com.shadowtools.features.auth.dto.filter.RoleFilterRequest;
import com.shadowtools.features.auth.dto.request.RoleRequest;
import com.shadowtools.features.auth.dto.response.RoleResponse;
import com.shadowtools.features.auth.service.RoleService;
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
@RequestMapping("/api/v1/admin/roles")
@RequiredArgsConstructor
public class AdminRoleController {

    private final RoleService roleService;

    /** Paged + searchable list for the Roles table (the plain GET below feeds dropdowns). */
    @PostMapping("/all")
    public ResponseEntity<ApiResponse<PaginationResponse<RoleResponse>>> search(
            @Valid @RequestBody RoleFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success("Roles retrieved successfully", roleService.search(filter)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<RoleResponse>>> getAll() {
        return ResponseEntity.ok(
                ApiResponse.success("Roles retrieved successfully", roleService.getAll()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<RoleResponse>> getById(@PathVariable UUID id) {
        return ResponseEntity.ok(
                ApiResponse.success("Role retrieved successfully", roleService.getById(id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<RoleResponse>> create(
            @Valid @RequestBody RoleRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Role created successfully", roleService.create(request)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<RoleResponse>> update(
            @PathVariable UUID id, @Valid @RequestBody RoleRequest request) {
        return ResponseEntity.ok(
                ApiResponse.success("Role updated successfully", roleService.update(id, request)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable UUID id) {
        roleService.delete(id);
        return ResponseEntity.ok(ApiResponse.success("Role deleted successfully"));
    }
}
