package com.shadowtools.features.auth.specification;

import com.shadowtools.enums.common.Status;
import com.shadowtools.enums.user.Role;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

public final class UserSpecification extends BaseSpecification {
    private UserSpecification() {}

    public static Specification<User> filter(String search, Role role, Status status) {
        return Specification.<User>where(active())
                .and((root, q, cb) -> role == null ? cb.conjunction() : cb.equal(root.get("role"), role))
                .and((root, q, cb) -> status == null ? cb.conjunction() : cb.equal(root.get("status"), status))
                .and((root, q, cb) -> {
                    if (search == null || search.isBlank()) return cb.conjunction();
                    String p = "%" + search.toLowerCase() + "%";
                    return cb.or(cb.like(cb.lower(root.get("email")), p), cb.like(cb.lower(root.get("displayName")), p));
                });
    }
}
