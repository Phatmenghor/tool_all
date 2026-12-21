package com.movie.features.auth.specification;

import com.movie.features.auth.dto.filter.UserFilterRequest;
import com.movie.features.auth.models.User;
import com.movie.shared.specification.BaseSpecification;

import org.springframework.data.jpa.domain.Specification;

/** Active records with optional role and status filters and the email/name search. */
public final class UserSpecification extends BaseSpecification {
    private static final String LOCAL_PROVIDER = "LOCAL";

    private UserSpecification() {}

    /** Combines the search, role and status filters of a request. */
    public static Specification<User> filter(UserFilterRequest filter) {
        Specification<User> specification =
                BaseSpecification.<User>active()
                        .and(codeIfPresent("role", filter.getRole()))
                        .and(equalIfPresent("status", filter.getStatus()))
                        .and(search(filter.getSearch(), "email", "displayName"));

        // Only local accounts exist: any other provider matches nothing.
        if (filter.getAuthProvider() != null && !LOCAL_PROVIDER.equals(filter.getAuthProvider())) {
            return specification.and((root, query, builder) -> builder.disjunction());
        }
        return specification;
    }
}
