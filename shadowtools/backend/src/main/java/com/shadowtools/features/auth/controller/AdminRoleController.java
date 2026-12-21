package com.shadowtools.features.auth.controller;

import com.shadowtools.features.auth.dto.RoleDtos.RoleFilterRequest;
import com.shadowtools.features.auth.dto.RoleDtos.RoleRequest;
import com.shadowtools.features.auth.dto.RoleDtos.RoleResponse;
import com.shadowtools.features.auth.service.RoleService;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** Exposes role management to administrators. */
@RestController
@RequestMapping("/api/v1/admin/roles")
@RequiredArgsConstructor
@PreAuthorize(Access.ADMIN)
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
