package com.shadowtools.features.auth.service;

import com.shadowtools.features.auth.dto.filter.RoleFilterRequest;
import com.shadowtools.features.auth.dto.request.RoleRequest;
import com.shadowtools.features.auth.dto.response.RoleResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import java.util.List;
import java.util.UUID;

/** Admin CRUD for roles. Every change evicts the role cache. */
public interface RoleService {

    PaginationResponse<RoleResponse> search(RoleFilterRequest f);

    List<RoleResponse> getAll();

    RoleResponse getById(UUID id);

    RoleResponse create(RoleRequest req);

    RoleResponse update(UUID id, RoleRequest req);

    void delete(UUID id);
}
