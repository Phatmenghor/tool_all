package com.shadowtools.features.auth.specification;

import com.shadowtools.enums.common.Status;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

public final class UserSpecification extends BaseSpecification {
    private UserSpecification() {}

    public static Specification<User> filter(String search, String role, Status status, String authProvider) {
        return Specification.<User>where(active())
                .and((root, q, cb) -> role == null || role.isBlank() ? cb.conjunction() : cb.equal(root.get("role"), role.toUpperCase()))
                .and((root, q, cb) -> authProvider == null || authProvider.isBlank() ? cb.conjunction() : cb.equal(root.get("authProvider"), authProvider.trim().toUpperCase()))
                .and((root, q, cb) -> status == null ? cb.conjunction() : cb.equal(root.get("status"), status))
                .and((root, q, cb) -> {
                    if (search == null || search.isBlank()) return cb.conjunction();
                    String p = "%" + search.toLowerCase() + "%";
                    return cb.or(cb.like(cb.lower(root.get("email")), p), cb.like(cb.lower(root.get("displayName")), p));
                });
    }
}
