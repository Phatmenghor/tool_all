package com.shadowtools.features.auth.service;

import com.shadowtools.features.auth.mapper.RoleMapper;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.admin.service.AuditLogService;
import com.shadowtools.features.auth.dto.RoleDtos.RoleFilterRequest;
import com.shadowtools.features.auth.dto.RoleDtos.RoleRequest;
import com.shadowtools.features.auth.dto.RoleDtos.RoleResponse;
import com.shadowtools.features.auth.models.Role;
import com.shadowtools.features.auth.repository.RoleRepository;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Admin CRUD for roles. Every change evicts the role cache and is written to the audit log. */
public interface RoleService {

    PaginationResponse<RoleResponse> search(RoleFilterRequest f);

    List<RoleResponse> getAll();

    RoleResponse create(RoleRequest req);

    RoleResponse update(UUID id, RoleRequest req);

    void delete(UUID id);
}
