package com.shadowtools.features.auth.controller;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.audit.service.AuditLogService;
import com.shadowtools.features.auth.models.Role;
import com.shadowtools.features.auth.repository.RoleRepository;
import com.shadowtools.features.auth.service.RoleCatalog;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.dto.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/** Dynamic role management: create / edit / delete roles and set admin-console access. */
@RestController
@RequestMapping("/api/v1/admin/roles")
@RequiredArgsConstructor
public class AdminRoleController {

    private final RoleRepository roleRepository;
    private final RoleCatalog roleCatalog;
    private final SecurityUtils securityUtils;
    private final AuditLogService auditLogService;
    private final com.shadowtools.shared.mapper.PaginationMapper paginationMapper;

    public record RoleResponse(UUID id, String code, String name, String description, long userCount,
                               java.time.LocalDateTime createdAt, java.time.LocalDateTime updatedAt, String createdBy, String updatedBy) {}

    @Data
    public static class RoleRequest {
        @Pattern(regexp = "^[A-Za-z][A-Za-z0-9_]{1,49}$", message = "Code: letters, digits, underscore (2-50)")
        private String code;
        @NotBlank @Size(max = 100) private String name;
        @Size(max = 500) private String description;
    }

    @lombok.EqualsAndHashCode(callSuper = true)
    @Data
    public static class RoleFilterRequest extends com.shadowtools.shared.dto.BaseFilterRequest {}

    /** Paged + searchable list for the Roles table (the plain GET below feeds dropdowns). */
    @PostMapping("/all")
    @PreAuthorize(Access.ADMIN)
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<com.shadowtools.shared.dto.PaginationResponse<RoleResponse>>> search(@Valid @RequestBody RoleFilterRequest f) {
        String q = "%" + (f.getSearch() == null ? "" : f.getSearch().trim().toLowerCase().replace("%", "").replace("_", "")) + "%";
        var page = roleRepository.search(q, com.shadowtools.shared.pagination.PaginationUtils.createPageable(f.getPageNo(), f.getPageSize(), f.getSortBy(), f.getSortDirection(), java.util.Set.of("createdAt", "updatedAt"), "createdAt", "ASC"));
        return ResponseEntity.ok(ApiResponse.success("Roles retrieved successfully", paginationMapper.toPaginationResponse(page, list -> list.stream().map(this::toResponse).toList())));
    }

    @GetMapping
    @PreAuthorize(Access.ADMIN)
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<RoleResponse>>> getAll() {
        return ResponseEntity.ok(ApiResponse.success("Roles retrieved successfully",
                roleRepository.findAllByIsDeletedFalseOrderByCreatedAtAsc().stream().map(this::toResponse).toList()));
    }

    @PostMapping
    @PreAuthorize(Access.ADMIN)
    @Transactional
    public ResponseEntity<ApiResponse<RoleResponse>> create(@Valid @RequestBody RoleRequest req) {
        if (req.getCode() == null || req.getCode().isBlank()) throw BusinessException.badRequest("Code is required");
        String code = req.getCode().trim().toUpperCase();
        if (roleRepository.existsByCodeIgnoreCase(code)) throw BusinessException.conflict("Role code already exists", "ROLE_EXISTS");
        Role role = new Role();
        role.setCode(code);
        apply(role, req);
        Role saved = roleRepository.save(role);
        afterChange("CREATE", saved);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Role created successfully", toResponse(saved)));
    }

    @PutMapping("/{id}")
    @PreAuthorize(Access.ADMIN)
    @Transactional
    public ResponseEntity<ApiResponse<RoleResponse>> update(@PathVariable UUID id, @Valid @RequestBody RoleRequest req) {
        Role role = find(id);
        apply(role, req);
        Role saved = roleRepository.save(role);
        afterChange("UPDATE", saved);
        return ResponseEntity.ok(ApiResponse.success("Role updated successfully", toResponse(saved)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize(Access.ADMIN)
    @Transactional
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable UUID id) {
        Role role = find(id);
        if (Access.CUSTOMER_ROLE.equalsIgnoreCase(role.getCode())) throw BusinessException.badRequest("The customer role cannot be deleted", "ROLE_CUSTOMER", null);
        if (roleRepository.countUsers(role.getCode()) > 0) throw BusinessException.conflict("Role is assigned to users; reassign them first", "ROLE_IN_USE");
        role.softDelete();
        role.setCode(role.getCode() + "_DELETED_" + System.currentTimeMillis());
        roleRepository.save(role);
        afterChange("DELETE", role);
        return ResponseEntity.ok(ApiResponse.success("Role deleted successfully"));
    }

    private void apply(Role role, RoleRequest req) {
        role.setName(req.getName().trim());
        role.setDescription(req.getDescription());
    }

    private Role find(UUID id) {
        return roleRepository.findByIdAndIsDeletedFalse(id).orElseThrow(() -> BusinessException.notFound("Role not found"));
    }

    private void afterChange(String action, Role r) {
        roleCatalog.evict();
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), action, "ROLE", r.getId().toString(), "code=" + r.getCode());
    }

    private RoleResponse toResponse(Role r) {
        return new RoleResponse(r.getId(), r.getCode(), r.getName(), r.getDescription(), roleRepository.countUsers(r.getCode()),
                r.getCreatedAt(), r.getUpdatedAt(), r.getCreatedBy(), r.getUpdatedBy());
    }
}
