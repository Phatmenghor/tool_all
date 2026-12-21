package com.shadowtools.features.auth.mapper;

import com.shadowtools.features.auth.dto.RoleDtos.RoleResponse;
import com.shadowtools.features.auth.models.Role;
import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;

/** Maps role entities to API responses. */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface RoleMapper {
    /** {@code userCount} is computed by the caller (one count query per role). */
    RoleResponse toResponse(Role role, long userCount);
}
