package com.shadowtools.features.admin.mapper;

import com.shadowtools.features.admin.dto.AuditDtos.AuditLogResponse;
import com.shadowtools.features.admin.models.AuditLog;
import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;

/** Maps audit events to administrator API responses. */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface AuditLogMapper {
    AuditLogResponse toResponse(AuditLog log);
}
