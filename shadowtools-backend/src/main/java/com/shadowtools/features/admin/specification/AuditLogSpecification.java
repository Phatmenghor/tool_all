package com.shadowtools.features.admin.specification;

import com.shadowtools.features.admin.dto.AuditDtos.AuditLogFilterRequest;
import com.shadowtools.features.admin.models.AuditLog;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

/** Audit log: optional action and entity type, search on actor email and details. */
public final class AuditLogSpecification extends BaseSpecification {
    private AuditLogSpecification() {}

    public static Specification<AuditLog> filter(AuditLogFilterRequest f) {
        return Specification.<AuditLog>where(codeIfPresent("action", f.getAction()))
                .and(codeIfPresent("entityType", f.getEntityType()))
                .and(search(f.getSearch(), "actorEmail", "details"));
    }
}
