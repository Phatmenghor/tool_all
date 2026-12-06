package com.shadowtools.features.audit.service.impl;

import com.shadowtools.features.audit.dto.filter.AuditLogFilterRequest;
import com.shadowtools.features.audit.dto.response.AuditLogResponse;
import com.shadowtools.features.audit.mapper.AuditLogMapper;
import com.shadowtools.features.audit.models.AuditLog;
import com.shadowtools.features.audit.repository.AuditLogRepository;
import com.shadowtools.features.audit.service.AuditLogService;
import com.shadowtools.features.audit.specification.AuditLogSpecification;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuditLogServiceImpl implements AuditLogService {

    private final AuditLogRepository auditLogRepository;
    private final AuditLogMapper auditLogMapper;
    private final PaginationMapper paginationMapper;

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(String actorEmail, String action, String entityType, String entityId, String details) {
        try {
            AuditLog entry = new AuditLog();
            entry.setActorEmail(actorEmail == null ? "system" : actorEmail);
            entry.setAction(action);
            entry.setEntityType(entityType);
            entry.setEntityId(entityId);
            entry.setDetails(details != null && details.length() > 2000 ? details.substring(0, 2000) : details);
            auditLogRepository.save(entry);
        } catch (Exception e) {
            log.error("Failed to write audit log action={} entity={}: {}", action, entityType, e.getMessage());
        }
    }

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<AuditLogResponse> getAll(AuditLogFilterRequest filter) {
        Page<AuditLog> page = auditLogRepository.findAll(
                AuditLogSpecification.filter(filter.getSearch(), filter.getAction(), filter.getEntityType()),
                PaginationUtils.createPageable(filter.getPageNo(), filter.getPageSize(), filter.getSortBy(), filter.getSortDirection(),
                        java.util.Set.of("createdAt"), "createdAt", "DESC"));
        return auditLogMapper.toPaginationResponse(page, paginationMapper);
    }
}
