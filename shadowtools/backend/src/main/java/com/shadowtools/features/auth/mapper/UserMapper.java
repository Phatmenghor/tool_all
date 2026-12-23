package com.shadowtools.features.auth.mapper;

import com.shadowtools.features.auth.component.RoleRegistry;
import com.shadowtools.features.auth.dto.request.ProfileUpdateRequest;
import com.shadowtools.features.auth.dto.request.RegisterRequest;
import com.shadowtools.features.auth.dto.request.UserCreateRequest;
import com.shadowtools.features.auth.dto.request.UserUpdateRequest;
import com.shadowtools.features.auth.dto.response.UserResponse;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.middleware.files.component.MediaUrls;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.utils.OptionalText;
import java.util.List;
import org.mapstruct.BeanMapping;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.Named;
import org.mapstruct.NullValuePropertyMappingStrategy;
import org.mapstruct.ReportingPolicy;
import org.springframework.data.domain.Page;

/** Maps account entities and request DTOs using MapStruct. */
@Mapper(
        componentModel = "spring",
        uses = {PaginationMapper.class, RoleRegistry.class, MediaUrls.class},
        unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface UserMapper {

    @Mapping(target = "roleName", source = "role", qualifiedByName = "roleNameOf")
    @Mapping(target = "adminAccess", source = "role", qualifiedByName = "adminAccessOf")
    @Mapping(target = "avatarUrl", source = "avatarUrl", qualifiedByName = MediaUrls.TO_PUBLIC)
    @Mapping(target = "coverUrl", source = "coverUrl", qualifiedByName = MediaUrls.TO_PUBLIC)
    @Mapping(target = "googleLinked", expression = "java(user.getGoogleSub() != null)")
    UserResponse toResponse(User user);

    List<UserResponse> toResponseList(List<User> users);

    /** Maps an administrator user-creation request into a new {@link User} entity. */
    @Mapping(target = "email", expression = "java(request.getEmail().toLowerCase())")
    @Mapping(target = "password", ignore = true)
    @Mapping(target = "role", ignore = true)
    @Mapping(target = "description", source = "description", qualifiedByName = "blankToNull")
    @Mapping(target = "jobTitle", source = "jobTitle", qualifiedByName = "blankToNull")
    @Mapping(target = "location", source = "location", qualifiedByName = "blankToNull")
    @Mapping(target = "phoneNumber", source = "phoneNumber", qualifiedByName = "blankToNull")
    @Mapping(target = "website", source = "website", qualifiedByName = "blankToNull")
    User toEntity(UserCreateRequest request);

    /** Maps a public registration request into a new {@link User} entity. */
    @Mapping(target = "email", expression = "java(request.getEmail().toLowerCase())")
    @Mapping(target = "password", ignore = true)
    User toEntity(RegisterRequest request);

    /** Applies mapped administrator update fields to an existing account entity. */
    @Mapping(target = "avatarUrl", source = "avatarUrl", qualifiedByName = MediaUrls.TO_STORED)
    @Mapping(target = "coverUrl", source = "coverUrl", qualifiedByName = MediaUrls.TO_STORED)
    @BeanMapping(nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    void updateEntity(UserUpdateRequest request, @MappingTarget User user);

    /** Applies mapped self-service profile fields to an existing account entity. */
    @Mapping(target = "avatarUrl", source = "avatarUrl", qualifiedByName = MediaUrls.TO_STORED)
    @Mapping(target = "coverUrl", source = "coverUrl", qualifiedByName = MediaUrls.TO_STORED)
    @Mapping(target = "phoneNumber", source = "phoneNumber", qualifiedByName = "blankToNull")
    @Mapping(target = "location", source = "location", qualifiedByName = "blankToNull")
    @Mapping(target = "website", source = "website", qualifiedByName = "blankToNull")
    @Mapping(target = "jobTitle", source = "jobTitle", qualifiedByName = "blankToNull")
    @BeanMapping(nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    void updateProfile(ProfileUpdateRequest request, @MappingTarget User user);

    @Named("blankToNull")
    default String blankToNull(String value) {
        return OptionalText.blankToNull(value);
    }

    default PaginationResponse<UserResponse> toPaginationResponse(
            Page<User> page, PaginationMapper paginationMapper) {
        return paginationMapper.toPaginationResponse(page, this::toResponseList);
    }
}
