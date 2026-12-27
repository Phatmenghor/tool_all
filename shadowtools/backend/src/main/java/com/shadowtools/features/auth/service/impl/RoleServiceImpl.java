package com.shadowtools.features.auth.service.impl;

import com.shadowtools.features.auth.specification.RoleSpecification;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.dto.filter.RoleFilterRequest;
import com.shadowtools.features.auth.dto.request.RoleRequest;
import com.shadowtools.features.auth.dto.response.RoleResponse;
import com.shadowtools.features.auth.mapper.RoleMapper;
import com.shadowtools.features.auth.models.Role;
import com.shadowtools.features.auth.repository.RoleRepository;
import com.shadowtools.features.auth.component.RoleRegistry;
import com.shadowtools.features.auth.service.RoleService;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Implements role search and administration. */
@Service
@RequiredArgsConstructor
@Transactional
public class RoleServiceImpl implements RoleService {

    private final RoleRepository roleRepository;
    private final RoleRegistry roleRegistry;
    private final PaginationMapper paginationMapper;
    private final RoleMapper roleMapper;

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<RoleResponse> search(RoleFilterRequest f) {
        var page =
                roleRepository.findAll(
                        RoleSpecification.filter(f), PaginationUtils.createPageable(f));
        return paginationMapper.toPaginationResponse(
                page, this::toResponses);
    }

    @Override
    @Transactional(readOnly = true)
    public List<RoleResponse> getAll() {
        return toResponses(roleRepository.findAllByIsDeletedFalseOrderByCreatedAtAsc());
    }

    @Override
    @Transactional(readOnly = true)
    public RoleResponse getById(UUID id) {
        return toResponse(find(id));
    }

    @Override
    public RoleResponse create(RoleRequest req) {
        if (req.getCode() == null || req.getCode().isBlank())
            throw BusinessException.badRequest("Code is required");
        String code = req.getCode().trim().toUpperCase(Locale.ROOT);
        if (roleRepository.existsByCodeIgnoreCase(code))
            throw BusinessException.conflict("Role code already exists", "ROLE_EXISTS");
        Role role = roleMapper.toEntity(req);
        role.setCode(code);
        Role saved = roleRepository.save(role);
        roleRegistry.evict();
        return toResponse(saved);
    }

    @Override
    public RoleResponse update(UUID id, RoleRequest req) {
        Role role = find(id);
        roleMapper.updateEntity(req, role);
        Role saved = roleRepository.save(role);
        roleRegistry.evict();
        return toResponse(saved);
    }

    @Override
    public void delete(UUID id) {
        Role role = roleRepository.findLockedByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> BusinessException.notFound("Role not found"));
        if (Access.CUSTOMER_ROLE.equalsIgnoreCase(role.getCode()))
            throw BusinessException.badRequest(
                    "The customer role cannot be deleted", "ROLE_CUSTOMER", null);
        if (roleRepository.countUsers(role.getCode()) > 0)
            throw BusinessException.conflict(
                    "Role is assigned to users; reassign them first", "ROLE_IN_USE");
        role.softDelete();
        role.setCode("~deleted-" + role.getId());
        roleRepository.save(role);
        roleRegistry.evict();
    }

    private Role find(UUID id) {
        return roleRepository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> BusinessException.notFound("Role not found"));
    }


    private List<RoleResponse> toResponses(List<Role> roles) {
        if (roles.isEmpty()) return List.of();
        Map<String, Long> counts = new HashMap<>();
        roleRepository.countUsersByRole(roles.stream().map(Role::getCode).toList())
                .forEach(row -> counts.put((String) row[0], (Long) row[1]));
        return roles.stream()
                .map(role -> roleMapper.toResponse(role, counts.getOrDefault(role.getCode(), 0L)))
                .toList();
    }

    private RoleResponse toResponse(Role r) {
        return roleMapper.toResponse(r, roleRepository.countUsers(r.getCode()));
    }
}
