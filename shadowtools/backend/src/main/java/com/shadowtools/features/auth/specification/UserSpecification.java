package com.shadowtools.features.auth.specification;

import com.shadowtools.features.auth.dto.UserDtos.UserFilterRequest;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

/**
 * Admin user list: not deleted, optional role / sign-in method / status, search on email and name.
 */
public final class UserSpecification extends BaseSpecification {
    private UserSpecification() {}

    public static Specification<User> filter(UserFilterRequest f) {
        return Specification.<User>where(active())
                .and(codeIfPresent("role", f.getRole()))
                .and(equalIfPresent("authProvider", f.getAuthProvider()))
                .and(equalIfPresent("status", f.getStatus()))
                .and(search(f.getSearch(), "email", "displayName"));
    }
}
