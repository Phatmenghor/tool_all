package com.shadowtools.security;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.models.User;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
public class SecurityUtils {

    /** Authenticated user or a 401 {@link BusinessException}. No DB access: user is the principal. */
    public User getCurrentUser() {
        return getCurrentUserOptional()
                .orElseThrow(() -> BusinessException.unauthorized("User not authenticated"));
    }

    /** Empty for anonymous callers - used by public endpoints that personalise when logged in. */
    public Optional<User> getCurrentUserOptional() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getPrincipal() instanceof CustomUserDetails d) {
            return Optional.of(d.getUser());
        }
        return Optional.empty();
    }
}
