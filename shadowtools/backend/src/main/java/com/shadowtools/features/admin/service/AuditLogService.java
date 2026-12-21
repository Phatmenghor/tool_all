package com.shadowtools.features.admin.service;

import com.shadowtools.features.admin.dto.AuditDtos.AuditLogFilterRequest;
import com.shadowtools.features.admin.dto.AuditDtos.AuditLogResponse;
import com.shadowtools.shared.dto.PaginationResponse;

/** Defines audit recording and query operations. */
public interface AuditLogService {

    /** Records an actor, action and target in the audit trail. */
    void record(
            String actorEmail, String action, String entityType, String entityId, String details);

    PaginationResponse<AuditLogResponse> getAll(AuditLogFilterRequest filter);
}
