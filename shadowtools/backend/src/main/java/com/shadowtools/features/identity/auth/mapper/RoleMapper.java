package com.shadowtools.features.identity.auth.mapper;

import com.shadowtools.features.identity.auth.dto.request.RoleRequest;
import com.shadowtools.features.identity.auth.dto.response.RoleResponse;
import com.shadowtools.features.identity.auth.models.Role;
import org.mapstruct.BeanMapping;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.ReportingPolicy;

/** Maps role entities and request DTOs using MapStruct. */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface RoleMapper {

    /** {@code userCount} is computed by the caller. */
    RoleResponse toResponse(Role role, long userCount);

    /** Maps a create request into a new {@link Role} entity (code is normalized by caller). */
    @Mapping(target = "code", ignore = true)
    @Mapping(target = "name", expression = "java(request.getName().trim())")
    Role toEntity(RoleRequest request);

    /** Applies editable fields from a role request onto an existing {@link Role} entity. */
    @Mapping(target = "code", ignore = true)
    @Mapping(target = "name", expression = "java(request.getName().trim())")
    @BeanMapping(ignoreByDefault = false)
    void updateEntity(RoleRequest request, @MappingTarget Role role);
}
