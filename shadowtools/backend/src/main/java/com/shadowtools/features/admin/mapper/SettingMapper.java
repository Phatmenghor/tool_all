package com.shadowtools.features.admin.mapper;

import com.shadowtools.features.admin.dto.SettingDtos.SettingResponse;
import com.shadowtools.features.admin.models.SiteSetting;
import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;

/** Maps setting records to administrator API responses. */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface SettingMapper {
    SettingResponse toResponse(SiteSetting setting);
}
