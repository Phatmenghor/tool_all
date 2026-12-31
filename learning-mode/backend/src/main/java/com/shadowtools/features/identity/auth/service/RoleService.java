package com.shadowtools.features.identity.auth.service;

import com.shadowtools.shared.dto.SearchFilterRequest;
import com.shadowtools.features.identity.auth.dto.request.RoleRequest;
import com.shadowtools.features.identity.auth.dto.response.RoleResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import java.util.List;
import java.util.UUID;

/** Admin CRUD for roles. Every change evicts the role cache. */
public interface RoleService {

    PaginationResponse<RoleResponse> search(SearchFilterRequest f);

    List<RoleResponse> getAll();

    RoleResponse create(RoleRequest req);

    RoleResponse update(UUID id, RoleRequest req);

    void delete(UUID id);
}
