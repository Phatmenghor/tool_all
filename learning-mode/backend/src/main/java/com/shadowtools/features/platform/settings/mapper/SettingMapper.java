package com.shadowtools.features.platform.settings.mapper;

import com.shadowtools.features.platform.settings.dto.request.SettingCreateRequest;
import com.shadowtools.features.platform.settings.dto.request.SettingUpdateRequest;
import com.shadowtools.features.platform.settings.dto.response.SettingResponse;
import com.shadowtools.features.platform.settings.models.SiteSetting;
import org.mapstruct.BeanMapping;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.NullValuePropertyMappingStrategy;
import org.mapstruct.ReportingPolicy;

/** Maps setting records and request DTOs using MapStruct. */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface SettingMapper {

    SettingResponse toResponse(SiteSetting setting);

    /** Maps a create request into a new {@link SiteSetting} entity. */
    SiteSetting toEntity(SettingCreateRequest request);

    /** Applies editable fields from an update request onto an existing {@link SiteSetting}. */
    @Mapping(target = "key", ignore = true)
    @Mapping(
            target = "description",
            nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    @BeanMapping(ignoreByDefault = false)
    void updateEntity(SettingUpdateRequest request, @MappingTarget SiteSetting setting);
}
