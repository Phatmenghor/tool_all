package com.movie.features.auth.service.impl;

import com.movie.exception.ApiException;
import com.movie.features.auth.component.AccountGuard;
import com.movie.features.auth.dto.filter.RoleFilterRequest;
import com.movie.features.auth.dto.request.RoleRequest;
import com.movie.features.auth.dto.response.RoleResponse;
import com.movie.features.auth.mapper.RoleMapper;
import com.movie.features.auth.models.Role;
import com.movie.features.auth.repository.AccountRepository;
import com.movie.features.auth.repository.RoleRepository;
import com.movie.features.auth.service.RoleAdministrationService;
import com.movie.features.auth.specification.RoleSpecification;
import com.movie.security.Security;
import com.movie.shared.constant.AuthConstants;
import com.movie.shared.constant.StaffRoles;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.mapper.PaginationMapper;
import com.movie.shared.pagination.PaginationUtils;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

/** Creates, lists, updates and soft-deletes roles. */
@Service
@RequiredArgsConstructor
public class RoleAdministrationServiceImpl implements RoleAdministrationService {
    private final RoleRepository roleRepository;
    private final AccountRepository accounts;
    private final AccountGuard guard;
    private final RoleMapper roleMapper;
    private final PaginationMapper pagination;

    @Override
    public PaginationResponse<RoleResponse> searchRoles(RoleFilterRequest filter) {
        // Filter by search text, then page in creation order.
        var page =
                roleRepository.findAll(
                        RoleSpecification.filter(filter), PaginationUtils.createPageable(filter));
        return pagination.toPaginationResponse(page.map(roleMapper::toResponse));
    }

    @Override
    public List<RoleResponse> roles() {
        return roleRepository
                .findAll(
                        RoleSpecification.filter(new RoleFilterRequest()),
                        PaginationUtils.sort("DESC"))
                .stream()
                .map(roleMapper::toResponse)
                .toList();
    }

    @Override
    public RoleResponse getRole(UUID id) {
        return roleMapper.toResponse(requireRole(id));
    }

    @Transactional
    @Override
    public RoleResponse createRole(RoleRequest request, Security.Principal actor) {
        if (request.getCode() == null
                || !AuthConstants.ROLE_CODE.matcher(request.getCode()).matches()) {
            throw ApiException.badRequest("Code: letters, digits, underscore (2-50)");
        }
        String code = request.getCode().toUpperCase(Locale.ROOT);

        guard.lockAdministration();
        var saved =
                roleRepository.saveAndFlush(roleMapper.toEntity(request, code, actor.getName()));
        return roleMapper.toResponse(saved);
    }

    @Transactional
    @Override
    public RoleResponse updateRole(UUID id, RoleRequest request, Security.Principal actor) {
        guard.lockAdministration();
        var role = requireRole(id);
        roleMapper.updateEntity(request, actor.getName(), role);
        roleRepository.flush();
        return roleMapper.toResponse(role);
    }

    @Transactional
    @Override
    public RoleResponse deleteRole(UUID id, Security.Principal actor) {
        guard.lockAdministration();
        var role = requireRole(id);

        // Built-in roles and roles with users must stay.
        String code = role.getCode();
        if (StaffRoles.isStaff(code)) {
            throw ApiException.badRequest("Built-in roles cannot be deleted");
        }
        if (accounts.countByRole(code) > 0) {
            throw ApiException.badRequest("This role still has assigned users");
        }

        role.softDelete(actor.getName());
        role.setUpdatedBy(actor.getName());
        roleRepository.flush();
        return roleMapper.toResponse(role);
    }

    private Role requireRole(UUID id) {
        return roleRepository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> ApiException.notFound("Role not found"));
    }
}
