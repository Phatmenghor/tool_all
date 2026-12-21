package com.shadowtools.features.admin.service.impl;

import com.shadowtools.features.admin.dto.AuditDtos.AuditLogFilterRequest;
import com.shadowtools.features.admin.dto.AuditDtos.AuditLogResponse;
import com.shadowtools.features.admin.mapper.AuditLogMapper;
import com.shadowtools.features.admin.models.AuditLog;
import com.shadowtools.features.admin.repository.AuditLogRepository;
import com.shadowtools.features.admin.service.AuditLogService;
import com.shadowtools.features.admin.specification.AuditLogSpecification;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Records audit events and serves paginated audit queries. */
@Service
@RequiredArgsConstructor
@Slf4j
public class AuditLogServiceImpl implements AuditLogService {

    private static final int MAX_AUDIT_DETAIL_LENGTH = 2000;

    private final AuditLogRepository auditLogRepository;
    private final PaginationMapper paginationMapper;
    private final AuditLogMapper auditLogMapper;

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(
            String actorEmail, String action, String entityType, String entityId, String details) {
        try {
            AuditLog entry = new AuditLog();
            entry.setActorEmail(actorEmail == null ? "system" : actorEmail);
            entry.setAction(action);
            entry.setEntityType(entityType);
            entry.setEntityId(entityId);
            entry.setDetails(
                    details != null && details.length() > MAX_AUDIT_DETAIL_LENGTH
                            ? details.substring(0, MAX_AUDIT_DETAIL_LENGTH)
                            : details);
            auditLogRepository.save(entry);
        } catch (Exception e) {
            log.error(
                    "Failed to write audit log action={} entity={}: {}",
                    action,
                    entityType,
                    e.getMessage());
        }
    }

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<AuditLogResponse> getAll(AuditLogFilterRequest filter) {
        Page<AuditLog> page =
                auditLogRepository.findAll(
                        AuditLogSpecification.filter(filter),
                        PaginationUtils.createPageable(
                                filter.getPageNo(),
                                filter.getPageSize(),
                                filter.getSortBy(),
                                filter.getSortDirection(),
                                Set.of("createdAt"),
                                "createdAt",
                                "DESC"));
        return paginationMapper.toPaginationResponse(
                page, list -> list.stream().map(auditLogMapper::toResponse).toList());
    }
}
