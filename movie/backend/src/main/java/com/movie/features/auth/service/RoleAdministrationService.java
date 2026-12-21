package com.movie.features.auth.service;

import com.movie.features.auth.dto.filter.RoleFilterRequest;
import com.movie.features.auth.dto.request.RoleRequest;
import com.movie.features.auth.dto.response.RoleResponse;
import com.movie.security.Security;
import com.movie.shared.dto.PaginationResponse;

import java.util.List;
import java.util.UUID;

/** Administration of roles. */
public interface RoleAdministrationService {
    PaginationResponse<RoleResponse> searchRoles(RoleFilterRequest filter);

    RoleResponse getRole(UUID id);

    List<RoleResponse> roles();

    RoleResponse createRole(RoleRequest request, Security.Principal actor);

    RoleResponse updateRole(UUID id, RoleRequest request, Security.Principal actor);

    RoleResponse deleteRole(UUID id, Security.Principal actor);
}
