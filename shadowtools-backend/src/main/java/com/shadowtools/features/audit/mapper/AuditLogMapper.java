package com.shadowtools.features.audit.mapper;

import com.shadowtools.features.audit.dto.response.AuditLogResponse;
import com.shadowtools.features.audit.models.AuditLog;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;
import org.springframework.data.domain.Page;

import java.util.List;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface AuditLogMapper {

    AuditLogResponse toResponse(AuditLog log);

    List<AuditLogResponse> toResponseList(List<AuditLog> logs);

    default PaginationResponse<AuditLogResponse> toPaginationResponse(Page<AuditLog> page, PaginationMapper paginationMapper) {
        return paginationMapper.toPaginationResponse(page, this::toResponseList);
    }
}
