package com.shadowtools.features.auth.service.impl;

import com.shadowtools.features.auth.specification.RoleSpecification;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.admin.service.AuditLogService;
import com.shadowtools.features.auth.dto.RoleDtos.RoleFilterRequest;
import com.shadowtools.features.auth.dto.RoleDtos.RoleRequest;
import com.shadowtools.features.auth.dto.RoleDtos.RoleResponse;
import com.shadowtools.features.auth.mapper.RoleMapper;
import com.shadowtools.features.auth.models.Role;
import com.shadowtools.features.auth.repository.RoleRepository;
import com.shadowtools.features.auth.service.RoleCatalog;
import com.shadowtools.features.auth.service.RoleService;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Implements role search and administration. */
@Service
@RequiredArgsConstructor
@Transactional
public class RoleServiceImpl implements RoleService {

    private static final Set<String> SORTABLE = Set.of("createdAt", "updatedAt");

    private final RoleRepository roleRepository;
    private final RoleCatalog roleCatalog;
    private final SecurityUtils securityUtils;
    private final AuditLogService auditLogService;
    private final PaginationMapper paginationMapper;
    private final RoleMapper roleMapper;

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<RoleResponse> search(RoleFilterRequest f) {
        var page =
                roleRepository.findAll(
                        RoleSpecification.filter(f),
                        PaginationUtils.createPageable(f, SORTABLE, "createdAt", "ASC"));
        return paginationMapper.toPaginationResponse(
                page, list -> list.stream().map(this::toResponse).toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<RoleResponse> getAll() {
        return roleRepository.findAllByIsDeletedFalseOrderByCreatedAtAsc().stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    public RoleResponse create(RoleRequest req) {
        if (req.getCode() == null || req.getCode().isBlank())
            throw BusinessException.badRequest("Code is required");
        String code = req.getCode().trim().toUpperCase();
        if (roleRepository.existsByCodeIgnoreCase(code))
            throw BusinessException.conflict("Role code already exists", "ROLE_EXISTS");
        Role role = new Role();
        role.setCode(code);
        apply(role, req);
        Role saved = roleRepository.save(role);
        afterChange("CREATE", saved);
        return toResponse(saved);
    }

    @Override
    public RoleResponse update(UUID id, RoleRequest req) {
        Role role = find(id);
        apply(role, req);
        Role saved = roleRepository.save(role);
        afterChange("UPDATE", saved);
        return toResponse(saved);
    }

    @Override
    public void delete(UUID id) {
        Role role = find(id);
        if (Access.CUSTOMER_ROLE.equalsIgnoreCase(role.getCode()))
            throw BusinessException.badRequest(
                    "The customer role cannot be deleted", "ROLE_CUSTOMER", null);
        if (roleRepository.countUsers(role.getCode()) > 0)
            throw BusinessException.conflict(
                    "Role is assigned to users; reassign them first", "ROLE_IN_USE");
        role.softDelete();
        role.setCode(role.getCode() + "_DELETED_" + System.currentTimeMillis());
        roleRepository.save(role);
        afterChange("DELETE", role);
    }

    private void apply(Role role, RoleRequest req) {
        role.setName(req.getName().trim());
        role.setDescription(req.getDescription());
    }

    private Role find(UUID id) {
        return roleRepository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> BusinessException.notFound("Role not found"));
    }

    private void afterChange(String action, Role r) {
        roleCatalog.evict();
        auditLogService.record(
                securityUtils.currentEmail(),
                action,
                "ROLE",
                r.getId().toString(),
                "code=" + r.getCode());
    }

    private RoleResponse toResponse(Role r) {
        return roleMapper.toResponse(r, roleRepository.countUsers(r.getCode()));
    }
}
