package com.shadowtools.features.auth.mapper;

import com.shadowtools.features.auth.dto.UserDtos.UserResponse;
import com.shadowtools.features.auth.dto.UserDtos.UserUpdateRequest;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.auth.service.RoleCatalog;
import com.shadowtools.features.media.component.MediaUrls;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import org.mapstruct.*;
import org.springframework.data.domain.Page;

import java.util.List;

/** Maps account entities and projections to API responses. */
@Mapper(
        componentModel = "spring",
        uses = {PaginationMapper.class, RoleCatalog.class, MediaUrls.class},
        unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface UserMapper {

    @Mapping(target = "roleName", source = "role", qualifiedByName = "roleNameOf")
    @Mapping(target = "adminAccess", source = "role", qualifiedByName = "adminAccessOf")
    @Mapping(target = "avatarUrl", source = "avatarUrl", qualifiedByName = MediaUrls.TO_PUBLIC)
    @Mapping(target = "coverUrl", source = "coverUrl", qualifiedByName = MediaUrls.TO_PUBLIC)
    @Mapping(target = "googleLinked", expression = "java(user.getGoogleSub() != null)")
    UserResponse toResponse(User user);

    List<UserResponse> toResponseList(List<User> users);

    /** Applies mapped request fields to an existing account entity. */
    @Mapping(target = "avatarUrl", source = "avatarUrl", qualifiedByName = MediaUrls.TO_STORED)
    @BeanMapping(nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    void updateEntity(UserUpdateRequest request, @MappingTarget User user);

    default PaginationResponse<UserResponse> toPaginationResponse(
            Page<User> page, PaginationMapper paginationMapper) {
        return paginationMapper.toPaginationResponse(page, this::toResponseList);
    }
}
