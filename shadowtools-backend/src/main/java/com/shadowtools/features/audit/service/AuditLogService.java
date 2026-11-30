package com.shadowtools.features.audit.service;

import com.shadowtools.features.audit.dto.filter.AuditLogFilterRequest;
import com.shadowtools.features.audit.dto.response.AuditLogResponse;
import com.shadowtools.shared.dto.PaginationResponse;

public interface AuditLogService {
    /** Persist an audit entry in its own transaction so failures never roll back the audited action. */
    void record(String actorEmail, String action, String entityType, String entityId, String details);

    PaginationResponse<AuditLogResponse> getAll(AuditLogFilterRequest filter);
}
