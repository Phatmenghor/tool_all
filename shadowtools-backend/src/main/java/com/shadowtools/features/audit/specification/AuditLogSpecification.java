package com.shadowtools.features.audit.specification;

import com.shadowtools.features.audit.models.AuditLog;
import org.springframework.data.jpa.domain.Specification;

public final class AuditLogSpecification {
    private AuditLogSpecification() {}

    public static Specification<AuditLog> filter(String search, String action, String entityType) {
        return Specification.<AuditLog>where((r, q, cb) -> action == null || action.isBlank()
                        ? cb.conjunction() : cb.equal(r.get("action"), action.toUpperCase()))
                .and((r, q, cb) -> entityType == null || entityType.isBlank()
                        ? cb.conjunction() : cb.equal(r.get("entityType"), entityType.toUpperCase()))
                .and((r, q, cb) -> {
                    if (search == null || search.isBlank()) return cb.conjunction();
                    String p = "%" + search.toLowerCase() + "%";
                    return cb.or(cb.like(cb.lower(r.get("actorEmail")), p), cb.like(cb.lower(r.get("details")), p));
                });
    }
}
