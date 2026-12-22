package com.shadowtools.free.features.management.mapper;

import com.shadowtools.free.features.management.dto.request.UpdateSettingsRequest;
import com.shadowtools.free.features.management.dto.response.PolicyResponse;
import com.shadowtools.free.features.quotas.models.Policy;
import org.mapstruct.Mapper;
import org.mapstruct.MappingTarget;
import org.mapstruct.ReportingPolicy;

/** Maps the policy row to what the bridge reads and applies what it sends. */
@Mapper(unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface SettingsMapper {

    PolicyResponse toResponse(Policy policy);

    void updateEntity(UpdateSettingsRequest request, @MappingTarget Policy policy);
}
