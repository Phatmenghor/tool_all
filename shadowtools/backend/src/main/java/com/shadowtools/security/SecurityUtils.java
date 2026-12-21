package com.shadowtools.security;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.models.User;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.UUID;

/** The one place services read the signed-in user (from the JWT principal, no DB query). */
@Component
public class SecurityUtils {

    /**
     * Authenticated user or a 401 {@link BusinessException}. No DB access: user is the principal.
     */
    public User getCurrentUser() {
        return getCurrentUserOptional()
                .orElseThrow(() -> BusinessException.unauthorized("User not authenticated"));
    }

    /** Empty for anonymous callers - used by public endpoints that personalise when logged in. */
    public Optional<User> getCurrentUserOptional() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null
                && auth.isAuthenticated()
                && auth.getPrincipal() instanceof CustomUserDetails d) {
            return Optional.of(d.getUser());
        }
        return Optional.empty();
    }

    /** Id of the signed-in user, or a 401. */
    public UUID currentUserId() {
        return getCurrentUser().getId();
    }

    /**
     * Email of the signed-in user, or a 401 - used as the actor in audit records and soft deletes.
     */
    public String currentEmail() {
        return getCurrentUser().getEmail();
    }

    /** Email of the signed-in user, or "system" for background work and anonymous calls. */
    public String currentActor() {
        return getCurrentUserOptional().map(User::getEmail).orElse("system");
    }
}
