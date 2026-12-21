package com.shadowtools.features.admin.service;

import com.shadowtools.features.admin.mapper.AuditLogMapper;
import com.shadowtools.features.admin.specification.AuditLogSpecification;
import com.shadowtools.features.admin.dto.AuditDtos.AuditLogFilterRequest;
import com.shadowtools.features.admin.dto.AuditDtos.AuditLogResponse;
import com.shadowtools.features.admin.models.AuditLog;
import com.shadowtools.features.admin.repository.AuditLogRepository;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import java.util.Set;

public interface AuditLogService {

    void record(String actorEmail, String action, String entityType, String entityId, String details);

    PaginationResponse<AuditLogResponse> getAll(AuditLogFilterRequest filter);
}
