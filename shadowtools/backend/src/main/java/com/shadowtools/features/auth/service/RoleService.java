package com.shadowtools.features.auth.service;

import com.shadowtools.features.auth.dto.RoleDtos.RoleFilterRequest;
import com.shadowtools.features.auth.dto.RoleDtos.RoleRequest;
import com.shadowtools.features.auth.dto.RoleDtos.RoleResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import java.util.List;
import java.util.UUID;

/** Admin CRUD for roles. Every change evicts the role cache and is written to the audit log. */
public interface RoleService {

    PaginationResponse<RoleResponse> search(RoleFilterRequest f);

    List<RoleResponse> getAll();

    RoleResponse create(RoleRequest req);

    RoleResponse update(UUID id, RoleRequest req);

    void delete(UUID id);
}
